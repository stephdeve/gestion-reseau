from datetime import datetime
from sqlalchemy import Column, DateTime, String, ForeignKey
from sqlalchemy.orm import declarative_base
from sqlalchemy.dialects.mysql import VARCHAR

Base = declarative_base()

UUID_LEN = 50


def UUIDColumn(foreign_key: str = None, **kwargs):
    """Colonne UUID (VARCHAR 50, collation utf8mb4)."""
    args = []
    if foreign_key:
        args.append(ForeignKey(foreign_key, ondelete="CASCADE"))
    return Column(VARCHAR(UUID_LEN, collation="utf8mb4_unicode_ci"), *args, **kwargs)


class TimestampMixin:
    """Mixin qui ajoute created_at et updated_at."""
    created_at = Column(DateTime, default=datetime.utcnow, nullable=False)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow, nullable=False)

    def to_dict(self) -> dict:
        result = {}
        for col in self.__table__.columns:
            val = getattr(self, col.name)
            if isinstance(val, datetime):
                val = val.isoformat()
            result[col.name] = val
        return result
