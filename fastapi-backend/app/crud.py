"""
Opérations CRUD – toutes les interactions avec la base de données.
"""
import hashlib
import uuid
from datetime import datetime
from typing import List, Optional

from sqlalchemy import or_, func
from sqlalchemy.orm import Session, joinedload

from . import models
from .schemas import (
    UserCreate, UserUpdate,
    ConversationCreate, ConversationUpdate,
    ParticipantCreate,
    MessageCreate, MessageUpdate,
)


# ─────────────────────────────────────────────────────────────────────────────
# Alerts
# ─────────────────────────────────────────────────────────────────────────────


async def list_alerts(db: Session, skip: int = 0, limit: int = 100, acknowledged: Optional[bool] = None):
    q = db.query(models.Alert).order_by(models.Alert.created_at.desc())
    if acknowledged is not None:
        q = q.filter(models.Alert.acknowledged == acknowledged)
    return q.offset(skip).limit(limit).all()


async def create_alert(
    db: Session,
    *,
    router_id: str | None,
    alert_type: models.AlertType,
    severity: models.AlertSeverity,
    title: str,
    message: str,
):
    a = models.Alert(
        router_id=str(router_id) if router_id is not None else None,
        alert_type=alert_type,
        severity=severity,
        title=title,
        message=message,
        acknowledged=False,
    )
    db.add(a)
    db.commit()
    db.refresh(a)
    return a


async def acknowledge_alert(db: Session, alert_id: str) -> bool:
    a = db.query(models.Alert).filter(models.Alert.id == alert_id).first()
    if not a:
        return False
    a.acknowledged = True
    a.updated_at = datetime.utcnow()
    db.commit()
    return True


async def alert_exists_recent(db: Session, *, router_id: str | None, alert_type: models.AlertType, seconds: int = 300) -> bool:
    cutoff = datetime.utcnow().timestamp() - seconds
    # created_at is datetime, compare via unix_timestamp if available (mysql)
    try:
        q = db.query(models.Alert).filter(
            models.Alert.alert_type == alert_type,
            func.unix_timestamp(models.Alert.created_at) >= cutoff,
        )
        if router_id is None:
            q = q.filter(models.Alert.router_id.is_(None))
        else:
            q = q.filter(models.Alert.router_id == str(router_id))
        return db.query(q.exists()).scalar() or False
    except Exception:
        # fallback without unix_timestamp
        q = db.query(models.Alert).filter(models.Alert.alert_type == alert_type)
        if router_id is None:
            q = q.filter(models.Alert.router_id.is_(None))
        else:
            q = q.filter(models.Alert.router_id == str(router_id))
        a = q.order_by(models.Alert.created_at.desc()).first()
        if not a or not a.created_at:
            return False
        return (datetime.utcnow() - a.created_at).total_seconds() <= seconds


# ─────────────────────────────────────────────────────────────────────────────
# Utilisateurs
# ─────────────────────────────────────────────────────────────────────────────

async def get_user(db: Session, user_id: str) -> Optional[models.User]:
    return db.query(models.User).filter(models.User.id == user_id).first()


async def get_user_by_username(db: Session, username: str) -> Optional[models.User]:
    return db.query(models.User).filter(models.User.username == username).first()


async def get_user_by_email(db: Session, email: str) -> Optional[models.User]:
    return db.query(models.User).filter(models.User.email == email).first()


async def search_users(db: Session, q: str, skip: int = 0, limit: int = 10) -> List[models.User]:
    pattern = f"%{q}%"
    return (
        db.query(models.User)
        .filter(
            or_(
                models.User.username.ilike(pattern),
                models.User.email.ilike(pattern),
                models.User.first_name.ilike(pattern),
                models.User.last_name.ilike(pattern),
            )
        )
        .offset(skip)
        .limit(limit)
        .all()
    )


async def create_user(db: Session, user: UserCreate) -> models.User:
    db_user = models.User(
        id=str(uuid.uuid4()),
        username=user.username,
        email=user.email,
        first_name=user.first_name,
        last_name=user.last_name,
        role=getattr(user, "role", None) or "ROLE_USER",
        hashed_password=hashlib.sha256(user.password.encode()).hexdigest(),
    )
    db.add(db_user)
    db.commit()
    db.refresh(db_user)
    return db_user


async def update_user(db: Session, user_id: str, user_update: UserUpdate) -> Optional[models.User]:
    user = await get_user(db, user_id)
    if not user:
        return None
    data = user_update.model_dump(exclude_unset=True)
    if "password" in data:
        data["hashed_password"] = hashlib.sha256(data.pop("password").encode()).hexdigest()
    for k, v in data.items():
        setattr(user, k, v)
    user.updated_at = datetime.utcnow()
    db.commit()
    db.refresh(user)
    return user


# ─────────────────────────────────────────────────────────────────────────────
# Conversations
# ─────────────────────────────────────────────────────────────────────────────

async def create_conversation(db: Session, conversation: ConversationCreate, creator_id: str) -> models.Conversation:
    participant_ids = list({p.user_id for p in conversation.participants})

    # Pour une conversation directe, chercher si elle existe déjà
    if not conversation.is_group and len(participant_ids) == 2:
        existing = await get_direct_conversation_between(db, participant_ids[0], participant_ids[1])
        if existing:
            return existing

    db_conv = models.Conversation(
        id=str(uuid.uuid4()),
        name=conversation.name,
        is_group=conversation.is_group,
        created_by=creator_id,
    )
    db.add(db_conv)

    for p in conversation.participants:
        db.add(models.Participant(
            id=str(uuid.uuid4()),
            user_id=p.user_id,
            conversation_id=db_conv.id,
            is_admin=p.is_admin,
            is_muted=p.is_muted,
        ))

    db.commit()
    db.refresh(db_conv)
    return db_conv


async def get_direct_conversation_between(db: Session, user_a: str, user_b: str) -> Optional[models.Conversation]:
    users = {user_a, user_b}
    conv = (
        db.query(models.Conversation)
        .join(models.Participant, models.Participant.conversation_id == models.Conversation.id)
        .filter(
            models.Conversation.is_group.is_(False),
            models.Participant.left_at.is_(None),
            models.Participant.user_id.in_(list(users)),
        )
        .group_by(models.Conversation.id)
        .having(func.count(func.distinct(models.Participant.user_id)) == 2)
        .order_by(models.Conversation.updated_at.desc())
        .first()
    )
    if conv:
        _ = conv.participants  # eager load
    return conv


async def get_conversation(db: Session, conversation_id: str) -> Optional[models.Conversation]:
    return (
        db.query(models.Conversation)
        .options(joinedload(models.Conversation.participants).joinedload(models.Participant.user))
        .filter(models.Conversation.id == conversation_id)
        .first()
    )


async def get_user_conversations(db: Session, user_id: str, skip: int = 0, limit: int = 100) -> List[models.Conversation]:
    subq = (
        db.query(models.Participant.conversation_id)
        .filter(models.Participant.user_id == user_id, models.Participant.left_at.is_(None))
        .distinct()
        .subquery()
    )
    return (
        db.query(models.Conversation)
        .join(subq, subq.c.conversation_id == models.Conversation.id)
        .options(joinedload(models.Conversation.participants).joinedload(models.Participant.user))
        .order_by(models.Conversation.updated_at.desc())
        .offset(skip)
        .limit(limit)
        .all()
    )


async def update_conversation(db: Session, conversation_id: str, update: ConversationUpdate) -> Optional[models.Conversation]:
    conv = await get_conversation(db, conversation_id)
    if not conv:
        return None
    for k, v in update.model_dump(exclude_unset=True).items():
        setattr(conv, k, v)
    conv.updated_at = datetime.utcnow()
    db.commit()
    db.refresh(conv)
    return conv


async def delete_conversation(db: Session, conversation_id: str) -> bool:
    conv = await get_conversation(db, conversation_id)
    if not conv:
        return False
    db.delete(conv)
    db.commit()
    return True


async def update_conversation_last_activity(db: Session, conversation_id: str) -> None:
    conv = db.query(models.Conversation).filter(models.Conversation.id == conversation_id).first()
    if conv:
        conv.updated_at = datetime.utcnow()
        db.commit()


# ─────────────────────────────────────────────────────────────────────────────
# Participants
# ─────────────────────────────────────────────────────────────────────────────

async def get_participant(db: Session, conversation_id: str, user_id: str) -> Optional[models.Participant]:
    return (
        db.query(models.Participant)
        .filter(
            models.Participant.conversation_id == conversation_id,
            models.Participant.user_id == user_id,
            models.Participant.left_at.is_(None),
        )
        .first()
    )


async def add_participant(db: Session, conversation_id: str, participant: ParticipantCreate) -> models.Participant:
    db_p = models.Participant(
        id=str(uuid.uuid4()),
        user_id=participant.user_id,
        conversation_id=conversation_id,
        is_admin=participant.is_admin,
        is_muted=participant.is_muted,
    )
    db.add(db_p)
    db.commit()
    db.refresh(db_p)
    await update_conversation_last_activity(db, conversation_id)
    return db_p


async def remove_participant(db: Session, participant_id: str) -> bool:
    p = db.query(models.Participant).filter(models.Participant.id == participant_id).first()
    if not p:
        return False
    p.left_at = datetime.utcnow()
    db.commit()
    return True


# ─────────────────────────────────────────────────────────────────────────────
# Messages
# ─────────────────────────────────────────────────────────────────────────────

async def create_message(db: Session, message: MessageCreate, sender_id: str) -> models.Message:
    # Mapper message_type str → enum
    from .models.message import MessageType as MT, MessageStatus as MS
    try:
        msg_type = MT(message.message_type) if isinstance(message.message_type, str) else message.message_type
    except ValueError:
        msg_type = MT.TEXT

    db_msg = models.Message(
        id=str(uuid.uuid4()),
        conversation_id=message.conversation_id,
        sender_id=sender_id,
        content=message.content,
        message_type=msg_type,
        reply_to_id=message.reply_to_id,
        status=MS.SENT,
        metadata_=message.metadata,
    )
    db.add(db_msg)
    db.commit()
    db.refresh(db_msg)
    return db_msg


async def get_message(db: Session, message_id: str) -> Optional[models.Message]:
    return (
        db.query(models.Message)
        .options(joinedload(models.Message.sender))
        .filter(models.Message.id == message_id)
        .first()
    )


async def get_messages(db: Session, conversation_id: str, skip: int = 0, limit: int = 50) -> List[models.Message]:
    return (
        db.query(models.Message)
        .options(joinedload(models.Message.sender))
        .filter(models.Message.conversation_id == conversation_id)
        .order_by(models.Message.created_at.desc())
        .offset(skip)
        .limit(limit)
        .all()
    )


async def mark_message_as_read(db: Session, message_id: str, user_id: str) -> bool:
    msg = await get_message(db, message_id)
    if not msg:
        return False
    if any(u.id == user_id for u in msg.read_by):
        return True
    user = db.query(models.User).filter(models.User.id == user_id).first()
    if not user:
        return False
    msg.read_by.append(user)
    db.commit()
    return True


async def mark_messages_as_read(db: Session, conversation_id: str, user_id: str) -> int:
    from .models.message import message_read_by
    unread = (
        db.query(models.Message)
        .filter(
            models.Message.conversation_id == conversation_id,
            models.Message.sender_id != user_id,
            ~models.Message.read_by.any(models.User.id == user_id),
        )
        .all()
    )
    count = 0
    for msg in unread:
        if await mark_message_as_read(db, msg.id, user_id):
            count += 1
    return count


async def delete_message(db: Session, message_id: str) -> bool:
    msg = await get_message(db, message_id)
    if not msg:
        return False
    db.delete(msg)
    db.commit()
    return True
