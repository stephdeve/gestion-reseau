import uuid
from datetime import datetime
from sqlalchemy import Column, String, Boolean, DateTime, ForeignKey
from sqlalchemy.orm import relationship
from .base import Base, TimestampMixin
from sqlalchemy.dialects.mysql import VARCHAR


class Conversation(Base, TimestampMixin):
    __tablename__ = "conversations"

    id = Column(VARCHAR(50, collation="utf8mb4_unicode_ci"), primary_key=True, default=lambda: str(uuid.uuid4()))
    name = Column(String(255), nullable=True)
    is_group = Column(Boolean, default=False)
    created_by = Column(VARCHAR(50, collation="utf8mb4_unicode_ci"), ForeignKey("users.id", ondelete="SET NULL"), nullable=True)

    participants = relationship("Participant", back_populates="conversation", cascade="all, delete-orphan")
    messages = relationship("Message", back_populates="conversation", cascade="all, delete-orphan", order_by="Message.created_at")

    def __repr__(self):
        return f"<Conversation id={self.id} name={self.name!r} is_group={self.is_group}>"


class Participant(Base, TimestampMixin):
    __tablename__ = "participants"

    id = Column(VARCHAR(50, collation="utf8mb4_unicode_ci"), primary_key=True, default=lambda: str(uuid.uuid4()))
    user_id = Column(VARCHAR(50, collation="utf8mb4_unicode_ci"), ForeignKey("users.id", ondelete="CASCADE"), nullable=False)
    conversation_id = Column(VARCHAR(50, collation="utf8mb4_unicode_ci"), ForeignKey("conversations.id", ondelete="CASCADE"), nullable=False)
    is_admin = Column(Boolean, default=False)
    is_muted = Column(Boolean, default=False)
    left_at = Column(DateTime, nullable=True)
    joined_at = Column(DateTime, default=datetime.utcnow)

    user = relationship("User", back_populates="conversations")
    conversation = relationship("Conversation", back_populates="participants")

    def __repr__(self):
        return f"<Participant user={self.user_id} conv={self.conversation_id}>"
