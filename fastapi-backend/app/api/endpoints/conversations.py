"""
Endpoints conversations : /api/conversations/...
"""
from typing import List
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from ...database import get_db
from ... import crud, models
from ...dependencies import get_current_user
from ...schemas.conversation import (
    ConversationCreate, ConversationUpdate, Conversation, ConversationDetail,
    ParticipantCreate, ParticipantOut,
)

router = APIRouter()


def _serialize(conv: models.Conversation) -> dict:
    """Sérialise une Conversation ORM en dict compatible avec le frontend."""
    participants = []
    for p in (conv.participants or []):
        user_data = None
        if p.user:
            user_data = {
                "id": p.user.id,
                "username": p.user.username,
                "email": p.user.email,
                "first_name": p.user.first_name,
                "last_name": p.user.last_name,
                "disabled": p.user.disabled,
                "created_at": p.user.created_at.isoformat() if p.user.created_at else None,
                "updated_at": p.user.updated_at.isoformat() if p.user.updated_at else None,
            }
        participants.append({
            "id": p.id,
            "user_id": p.user_id,
            "conversation_id": p.conversation_id,
            "is_admin": p.is_admin,
            "is_muted": p.is_muted,
            "joined_at": p.joined_at.isoformat() if p.joined_at else None,
            "left_at": p.left_at.isoformat() if p.left_at else None,
            "user": user_data,
        })
    return {
        "id": conv.id,
        "name": conv.name,
        "is_group": conv.is_group,
        "created_by": conv.created_by,
        "participants": participants,
        "unread_count": 0,
        "created_at": conv.created_at.isoformat() if conv.created_at else None,
        "updated_at": conv.updated_at.isoformat() if conv.updated_at else None,
    }


@router.post("/")
async def create_conversation(
    payload: ConversationCreate,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    """Crée une nouvelle conversation (directe ou groupe)."""
    # S'assurer que l'utilisateur courant est dans les participants
    ids = {p.user_id for p in payload.participants}
    if current_user.id not in ids:
        payload.participants.append(ParticipantCreate(user_id=current_user.id, is_admin=True))

    conv = await crud.create_conversation(db, payload, creator_id=current_user.id)
    return _serialize(conv)


@router.get("/")
async def list_conversations(
    skip: int = 0,
    limit: int = 100,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    """Liste les conversations de l'utilisateur connecté."""
    convs = await crud.get_user_conversations(db, user_id=current_user.id, skip=skip, limit=limit)
    return [_serialize(c) for c in convs]


@router.get("/{conversation_id}")
async def get_conversation(
    conversation_id: str,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    """Détails d'une conversation (réservé aux participants)."""
    participant = await crud.get_participant(db, conversation_id=conversation_id, user_id=current_user.id)
    if not participant:
        raise HTTPException(status.HTTP_403_FORBIDDEN, detail="Accès refusé")

    conv = await crud.get_conversation(db, conversation_id=conversation_id)
    if not conv:
        raise HTTPException(status.HTTP_404_NOT_FOUND, detail="Conversation non trouvée")

    return _serialize(conv)


@router.put("/{conversation_id}")
async def update_conversation(
    conversation_id: str,
    update: ConversationUpdate,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    """Met à jour une conversation (admin seulement)."""
    p = await crud.get_participant(db, conversation_id=conversation_id, user_id=current_user.id)
    if not p or not p.is_admin:
        raise HTTPException(status.HTTP_403_FORBIDDEN, detail="Action non autorisée")

    conv = await crud.update_conversation(db, conversation_id=conversation_id, update=update)
    return _serialize(conv)


@router.delete("/{conversation_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_conversation(
    conversation_id: str,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    """Supprime une conversation (admin seulement)."""
    p = await crud.get_participant(db, conversation_id=conversation_id, user_id=current_user.id)
    if not p or not p.is_admin:
        raise HTTPException(status.HTTP_403_FORBIDDEN, detail="Action non autorisée")
    await crud.delete_conversation(db, conversation_id=conversation_id)


@router.post("/{conversation_id}/participants")
async def add_participant(
    conversation_id: str,
    participant: ParticipantCreate,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    """Ajoute un participant (admin seulement)."""
    admin_p = await crud.get_participant(db, conversation_id=conversation_id, user_id=current_user.id)
    if not admin_p or not admin_p.is_admin:
        raise HTTPException(status.HTTP_403_FORBIDDEN, detail="Action non autorisée")

    existing = await crud.get_participant(db, conversation_id=conversation_id, user_id=participant.user_id)
    if existing:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, detail="L'utilisateur est déjà dans la conversation")

    p = await crud.add_participant(db, conversation_id=conversation_id, participant=participant)
    return {"success": True, "data": {"participant": {"id": p.id, "user_id": p.user_id, "conversation_id": p.conversation_id}}}


@router.delete("/{conversation_id}/participants/{user_id}", status_code=status.HTTP_204_NO_CONTENT)
async def remove_participant(
    conversation_id: str,
    user_id: str,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    """Retire un participant (admin ou auto-départ)."""
    if current_user.id != user_id:
        admin_p = await crud.get_participant(db, conversation_id=conversation_id, user_id=current_user.id)
        if not admin_p or not admin_p.is_admin:
            raise HTTPException(status.HTTP_403_FORBIDDEN, detail="Action non autorisée")

    p = await crud.get_participant(db, conversation_id=conversation_id, user_id=user_id)
    if not p:
        raise HTTPException(status.HTTP_404_NOT_FOUND, detail="Participant non trouvé")
    await crud.remove_participant(db, participant_id=p.id)
