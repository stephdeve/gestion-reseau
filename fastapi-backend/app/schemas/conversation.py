from datetime import datetime
from typing import List, Optional
from pydantic import BaseModel
from .user import User
from .message import Message


class ParticipantCreate(BaseModel):
    user_id: str
    is_admin: bool = False
    is_muted: bool = False


class ParticipantOut(BaseModel):
    id: str
    user_id: str
    conversation_id: str
    is_admin: bool = False
    is_muted: bool = False
    joined_at: Optional[datetime] = None
    left_at: Optional[datetime] = None
    user: Optional[User] = None

    model_config = {"from_attributes": True}


class ConversationCreate(BaseModel):
    name: Optional[str] = None
    is_group: bool = False
    participants: List[ParticipantCreate] = []


class ConversationUpdate(BaseModel):
    name: Optional[str] = None
    is_group: Optional[bool] = None


class Conversation(BaseModel):
    id: str
    name: Optional[str] = None
    is_group: bool = False
    created_by: Optional[str] = None
    participants: List[ParticipantOut] = []
    unread_count: int = 0
    created_at: datetime
    updated_at: datetime

    model_config = {"from_attributes": True}


class ConversationDetail(Conversation):
    messages: List[Message] = []
