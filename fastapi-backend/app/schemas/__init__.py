"""Schémas Pydantic – exports centralisés."""

from .user import (
    UserBase, UserCreate, UserUpdate,
    User, UserInDB,
)
from .message import (
    MessageType, MessageStatus,
    MessageCreate, MessageUpdate,
    Message, MessageInDB,
)
from .conversation import (
    ParticipantCreate, ParticipantOut,
    ConversationCreate, ConversationUpdate,
    Conversation, ConversationDetail,
)
from .alert import AlertOut, AlertAckRequest

__all__ = [
    # user
    "UserBase", "UserCreate", "UserUpdate", "User", "UserInDB",
    # message
    "MessageType", "MessageStatus", "MessageCreate", "MessageUpdate", "Message", "MessageInDB",
    # conversation
    "ParticipantCreate", "ParticipantOut",
    "ConversationCreate", "ConversationUpdate", "Conversation", "ConversationDetail",
    # alerts
    "AlertOut", "AlertAckRequest",
]
