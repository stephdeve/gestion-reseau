from __future__ import annotations

import os
import smtplib
import uuid
from email.message import EmailMessage

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session

from ...database import get_db
from ...dependencies import get_current_user
from ... import crud, models
from ...schemas.alert import AlertAckRequest
from ...schemas.message import MessageCreate
from ...schemas.conversation import ConversationCreate, ParticipantCreate

router = APIRouter()


def _require_admin(user: models.User):
    if user.role not in ("ROLE_ADMIN", "ROLE_NETWORK_ADMIN"):
        raise HTTPException(status_code=403, detail="Accès réservé aux administrateurs")


def _serialize_alert(a: models.Alert) -> dict:
    return {
        "id": a.id,
        "router_id": a.router_id,
        "alert_type": a.alert_type.value if a.alert_type else None,
        "severity": a.severity.value if a.severity else None,
        "title": a.title,
        "message": a.message,
        "acknowledged": a.acknowledged,
        "created_at": a.created_at.isoformat() if a.created_at else None,
    }


def _smtp_send(subject: str, content: str, to_email: str) -> None:
    host = os.getenv("SMTP_HOST")
    port = int(os.getenv("SMTP_PORT", "587"))
    user = os.getenv("SMTP_USER")
    password = os.getenv("SMTP_PASSWORD")
    from_email = os.getenv("SMTP_FROM", user or "no-reply@example.com")

    if not host:
        return

    msg = EmailMessage()
    msg["Subject"] = subject
    msg["From"] = from_email
    msg["To"] = to_email
    msg.set_content(content)

    with smtplib.SMTP(host, port, timeout=10) as s:
        s.starttls()
        if user and password:
            s.login(user, password)
        s.send_message(msg)


async def _notify_admins(db: Session, *, title: str, content: str) -> None:
    # Email: to all admins with an email
    admins = db.query(models.User).filter(models.User.role.in_(["ROLE_ADMIN", "ROLE_NETWORK_ADMIN"])).all()
    for u in admins:
        if u.email:
            try:
                _smtp_send(subject=title, content=content, to_email=u.email)
            except Exception:
                pass

    # Internal messaging: post in an "Alertes réseau" group conversation (create if missing)
    conv = db.query(models.Conversation).filter(models.Conversation.name == "Alertes réseau", models.Conversation.is_group == True).first()  # noqa: E712
    if not conv:
        if not admins:
            return
        payload = ConversationCreate(
            name="Alertes réseau",
            is_group=True,
            participants=[ParticipantCreate(user_id=u.id, is_admin=True) for u in admins],
        )
        # creator = first admin
        conv = await crud.create_conversation(db, payload, creator_id=admins[0].id)

    if not admins:
        return
    sys_sender = admins[0].id
    msg = MessageCreate(
        conversation_id=conv.id,
        content=content,
        message_type="system",
        reply_to_id=None,
        metadata={"title": title, "kind": "alert", "alert_id": str(uuid.uuid4())},
    )
    await crud.create_message(db, msg, sender_id=sys_sender)
    await crud.update_conversation_last_activity(db, conv.id)


@router.get("/", summary="Lister les alertes")
async def list_alerts(
    skip: int = 0,
    limit: int = 100,
    acknowledged: bool | None = Query(None),
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    _require_admin(current_user)
    items = await crud.list_alerts(db, skip=skip, limit=limit, acknowledged=acknowledged)
    return {"success": True, "data": {"items": [_serialize_alert(a) for a in items]}}


@router.post("/ack", summary="Acquitter une alerte")
async def ack_alert(
    body: AlertAckRequest,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    _require_admin(current_user)
    ok = await crud.acknowledge_alert(db, body.alert_id)
    if not ok:
        raise HTTPException(status_code=404, detail="Alerte non trouvée")
    return {"success": True}


@router.post("/test", summary="Créer une alerte de test + notifier")
async def test_alert(
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    _require_admin(current_user)
    a = await crud.create_alert(
        db,
        router_id=None,
        alert_type=models.AlertType.INTRUSION,
        severity=models.AlertSeverity.WARNING,
        title="Alerte de test",
        message="Ceci est une alerte de test.",
    )
    await _notify_admins(db, title=a.title, content=a.message)
    return {"success": True, "data": {"alert": _serialize_alert(a)}}
