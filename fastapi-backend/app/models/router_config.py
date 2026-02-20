from sqlalchemy import Column, String, Integer, Boolean
from sqlalchemy.dialects.mysql import VARCHAR

from .base import Base, TimestampMixin


class RouterConfig(Base, TimestampMixin):
    __tablename__ = "router_configs"

    id = Column(Integer, primary_key=True, index=True, autoincrement=True)
    name = Column(String(100), nullable=False)
    host = Column(String(255), nullable=False)
    port = Column(Integer, nullable=False, default=8728)
    use_ssl = Column(Boolean, nullable=False, default=False)
    username = Column(String(100), nullable=False)

    # Note: stored as plain text for now. Do not expose via API responses.
    # In production, encrypt at rest or use a secret manager.
    password = Column(String(255), nullable=True)

    is_active = Column(Boolean, nullable=False, default=False)

    def __repr__(self):
        return f"<RouterConfig id={self.id} name={self.name!r} host={self.host!r}>"
