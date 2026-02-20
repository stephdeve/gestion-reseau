import uuid
from datetime import datetime
from enum import Enum as PyEnum
from sqlalchemy import Column, String, Text, ForeignKey, DateTime, Enum, JSON, Table
from sqlalchemy.orm import relationship
from .base import Base, TimestampMixin
from sqlalchemy.dialects.mysql import VARCHAR

UUID_LEN = 50

# Table d'association message ↔ utilisateurs ayant lu
message_read_by = Table(
    "message_read_by",
    Base.metadata,
    Column("message_id", VARCHAR(UUID_LEN, collation="utf8mb4_unicode_ci"), ForeignKey("messages.id", ondelete="CASCADE"), primary_key=True),
    Column("user_id", VARCHAR(UUID_LEN, collation="utf8mb4_unicode_ci"), ForeignKey("users.id", ondelete="CASCADE"), primary_key=True),
)


class MessageType(PyEnum):
    TEXT = "text"
    IMAGE = "image"
    FILE = "file"
    SYSTEM = "system"


class MessageStatus(PyEnum):
    SENDING = "sending"
    SENT = "sent"
    DELIVERED = "delivered"
    READ = "read"
    FAILED = "failed"


class Message(Base, TimestampMixin):
    __tablename__ = "messages"

    id = Column(VARCHAR(UUID_LEN, collation="utf8mb4_unicode_ci"), primary_key=True, default=lambda: str(uuid.uuid4()))
    conversation_id = Column(VARCHAR(UUID_LEN, collation="utf8mb4_unicode_ci"), ForeignKey("conversations.id", ondelete="CASCADE"), nullable=False)
    sender_id = Column(VARCHAR(UUID_LEN, collation="utf8mb4_unicode_ci"), ForeignKey("users.id", ondelete="SET NULL"), nullable=True)
    reply_to_id = Column(VARCHAR(UUID_LEN, collation="utf8mb4_unicode_ci"), ForeignKey("messages.id", ondelete="SET NULL"), nullable=True)
    content = Column(Text, nullable=False)
    message_type = Column(Enum(MessageType), default=MessageType.TEXT, nullable=False)
    status = Column(Enum(MessageStatus), default=MessageStatus.SENT, nullable=False)
    metadata_ = Column("metadata", JSON, nullable=True)

    sender = relationship("User", back_populates="messages")
    conversation = relationship("Conversation", back_populates="messages")
    reply_to = relationship("Message", remote_side=[id], post_update=True)
    read_by = relationship("User", secondary=message_read_by, back_populates="read_messages")

    def __repr__(self):
        return f"<Message id={self.id} type={self.message_type} status={self.status}>"

    def to_dict(self) -> dict:
        return {
            "id": self.id,
            "conversation_id": self.conversation_id,
            "sender_id": self.sender_id,
            "content": self.content,
            "message_type": self.message_type.value if self.message_type else "text",
            "status": self.status.value if self.status else "sent",
            "created_at": self.created_at.isoformat() if self.created_at else None,
            "updated_at": self.updated_at.isoformat() if self.updated_at else None,
            "reply_to_id": self.reply_to_id,
            "metadata": self.metadata_ or {},
        }
