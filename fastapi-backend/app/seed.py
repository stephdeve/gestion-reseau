import os
import logging
import hashlib
import uuid

from .database import get_db_ctx
from . import models

logger = logging.getLogger(__name__)


def seed_admin_user() -> None:
    email = os.getenv("ADMIN_EMAIL", "admin@gmail.com")
    username = os.getenv("ADMIN_USERNAME", "admin")
    password = os.getenv("ADMIN_PASSWORD", "admin@gmail.com")
    role = os.getenv("ADMIN_ROLE", "ROLE_NETWORK_ADMIN")

    with get_db_ctx() as db:
        existing = db.query(models.User).filter(models.User.email == email).first()

        if existing:
            updated = False
            if getattr(existing, "role", None) != role:
                existing.role = role
                updated = True
            if getattr(existing, "username", None) != username:
                existing.username = username
                updated = True
            if getattr(existing, "first_name", None) != "admin":
                existing.first_name = "admin"
                updated = True
            if getattr(existing, "last_name", None) != "admin":
                existing.last_name = "admin"
                updated = True

            if updated:
                db.commit()
                db.refresh(existing)
                logger.info("Seed: utilisateur admin existant mis à jour (%s)", email)
            else:
                logger.info("Seed: utilisateur admin déjà présent (%s)", email)
            return

        db_user = models.User(
            id=str(uuid.uuid4()),
            username=username,
            email=email,
            first_name="admin",
            last_name="admin",
            role=role,
            hashed_password=hashlib.sha256(password.encode()).hexdigest(),
            disabled=False,
        )
        db.add(db_user)
        db.commit()
        db.refresh(db_user)
        logger.info("Seed: utilisateur admin créé (%s) role=%s", email, role)
