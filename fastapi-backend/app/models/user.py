from datetime import datetime
from sqlalchemy import Column, String, Boolean, DateTime, ForeignKey
from sqlalchemy.orm import relationship
from .base import Base, TimestampMixin
from sqlalchemy.dialects.mysql import VARCHAR


class User(Base, TimestampMixin):
    __tablename__ = "users"

    id = Column(VARCHAR(50, collation="utf8mb4_unicode_ci"), primary_key=True, index=True)
    username = Column(String(50), unique=True, index=True, nullable=False)
    email = Column(String(100), unique=True, index=True, nullable=True)
    hashed_password = Column(String(255), nullable=True)
    first_name = Column(String(50), nullable=True)
    last_name = Column(String(50), nullable=True)
    disabled = Column(Boolean, default=False)
    role = Column(String(50), nullable=False, default="ROLE_USER")

    # Relations
    conversations = relationship("Participant", back_populates="user")
    messages = relationship("Message", back_populates="sender")
    read_messages = relationship("Message", secondary="message_read_by", back_populates="read_by")
    devices = relationship("Device", back_populates="user")
    network_accesses = relationship("NetworkAccess", back_populates="user")

    def __repr__(self):
        return f"<User id={self.id} username={self.username!r}>"


class UserPublicKey(Base):
    __tablename__ = "user_public_keys"

    id = Column(VARCHAR(50, collation="utf8mb4_unicode_ci"), primary_key=True, index=True)
    user_id = Column(VARCHAR(50, collation="utf8mb4_unicode_ci"), ForeignKey("users.id", ondelete="CASCADE"), unique=True)
    public_key = Column(String(4096), nullable=False)
    algorithm = Column(String(50), default="RSA-2048")
    created_at = Column(DateTime, default=datetime.utcnow)

    user = relationship("User")
