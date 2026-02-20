"""
Endpoints messages : /api/messages/...
"""
import uuid
from pathlib import Path
from datetime import datetime
from typing import List, Optional

from fastapi import APIRouter, Depends, File, HTTPException, UploadFile, status
from sqlalchemy.orm import Session

from ...database import get_db
from ... import crud, models
from ...dependencies import get_current_user
from ...schemas.message import MessageCreate, Message as MessageSchema

router = APIRouter()


def _serialize_message(msg: models.Message) -> dict:
    sender = None
    if msg.sender:
        sender = {
            "id": msg.sender.id,
            "username": msg.sender.username,
            "email": msg.sender.email,
            "first_name": msg.sender.first_name,
            "last_name": msg.sender.last_name,
        }
    return {
        "id": msg.id,
        "conversation_id": msg.conversation_id,
        "sender_id": msg.sender_id,
        "sender": sender,
        "content": msg.content,
        "message_type": msg.message_type.value if msg.message_type else "text",
        "status": msg.status.value if msg.status else "sent",
        "reply_to_id": msg.reply_to_id,
        "metadata": msg.metadata_ or {},
        "created_at": msg.created_at.isoformat() if msg.created_at else None,
        "updated_at": msg.updated_at.isoformat() if msg.updated_at else None,
    }


@router.get("/{conversation_id}")
async def get_messages(
    conversation_id: str,
    skip: int = 0,
    limit: int = 50,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    """Récupère les messages d'une conversation (utilisateur doit être participant)."""
    p = await crud.get_participant(db, conversation_id=conversation_id, user_id=current_user.id)
    if not p:
        raise HTTPException(status.HTTP_403_FORBIDDEN, detail="Accès refusé")

    # Marquer comme lu
    await crud.mark_messages_as_read(db, conversation_id=conversation_id, user_id=current_user.id)

    messages = await crud.get_messages(db, conversation_id=conversation_id, skip=skip, limit=limit)
    return [_serialize_message(m) for m in messages]


@router.post("/send")
async def send_message(
    payload: MessageCreate,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    """Envoie un message via HTTP (alternative au Socket.IO)."""
    p = await crud.get_participant(db, conversation_id=payload.conversation_id, user_id=current_user.id)
    if not p:
        raise HTTPException(status.HTTP_403_FORBIDDEN, detail="Accès refusé")

    msg = await crud.create_message(db, payload, sender_id=current_user.id)
    await crud.update_conversation_last_activity(db, payload.conversation_id)
    return {"success": True, "data": {"message": _serialize_message(msg)}}


@router.post("/upload")
async def upload_attachment(
    file: UploadFile = File(...),
    current_user: models.User = Depends(get_current_user),
):
    """Upload un fichier – retourne l'URL d'accès."""
    if not file.filename:
        raise HTTPException(400, detail="Nom de fichier manquant")

    base_dir = Path(__file__).resolve().parents[3]
    upload_dir = base_dir / "uploads"
    upload_dir.mkdir(parents=True, exist_ok=True)

    ext = Path(file.filename).suffix
    safe_name = f"{uuid.uuid4().hex}{ext}"
    dest = upload_dir / safe_name

    content = await file.read()
    if len(content) > 20 * 1024 * 1024:
        raise HTTPException(413, detail="Fichier trop volumineux (max 20 Mo)")

    dest.write_bytes(content)

    return {
        "success": True,
        "data": {
            "url": f"/uploads/{safe_name}",
            "name": file.filename,
            "size": len(content),
            "type": file.content_type or "application/octet-stream",
        },
    }


@router.post("/{message_id}/read", status_code=status.HTTP_204_NO_CONTENT)
async def mark_as_read(
    message_id: str,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    """Marque un message spécifique comme lu."""
    await crud.mark_message_as_read(db, message_id=message_id, user_id=current_user.id)


@router.delete("/{message_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_message(
    message_id: str,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    """Supprime un message (expéditeur uniquement)."""
    msg = await crud.get_message(db, message_id=message_id)
    if not msg:
        raise HTTPException(status.HTTP_404_NOT_FOUND, detail="Message non trouvé")
    if msg.sender_id != current_user.id:
        raise HTTPException(status.HTTP_403_FORBIDDEN, detail="Action non autorisée")
    await crud.delete_message(db, message_id=message_id)
