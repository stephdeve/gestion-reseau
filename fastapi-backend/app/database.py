"""
Configuration SQLAlchemy – connexion synchrone (MySQL via pymysql).
"""
import os
from contextlib import contextmanager
from typing import Generator

from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker, Session as _Session
from dotenv import load_dotenv

load_dotenv()

DATABASE_URL = os.getenv(
    "DATABASE_URL",
    "mysql+pymysql://network_user:Network%40123@localhost:3306/gestion-reseau"
)

engine = create_engine(
    DATABASE_URL,
    pool_pre_ping=True,
    pool_size=10,
    max_overflow=20,
    pool_recycle=3600,
    echo=os.getenv("SQL_ECHO", "false").lower() == "true",
)

SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)

# Importer Base après la création du moteur
from .models.base import Base  # noqa: E402


def get_db() -> Generator[_Session, None, None]:
    """Dépendance FastAPI – session de base de données."""
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


@contextmanager
def get_db_ctx() -> Generator[_Session, None, None]:
    """Gestionnaire de contexte – utilisé en dehors des routes FastAPI."""
    db = SessionLocal()
    try:
        yield db
        db.commit()
    except Exception:
        db.rollback()
        raise
    finally:
        db.close()


def init_db() -> None:
    """Crée toutes les tables si elles n'existent pas."""
    # Importer tous les modèles pour que SQLAlchemy les enregistre
    from .models import User, UserPublicKey, Conversation, Participant, Message, Device, NetworkAccess, RouterConfig, Alert  # noqa
    Base.metadata.create_all(bind=engine)
