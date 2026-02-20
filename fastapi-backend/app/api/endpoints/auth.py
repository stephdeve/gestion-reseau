"""
Endpoints d'authentification : /api/auth/...
"""
import hashlib
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, EmailStr
from sqlalchemy.orm import Session

from ...database import get_db
from ... import crud, models
from ...schemas.user import User as UserSchema, UserCreate
from ...auth_utils import create_access_token, decode_token
from ...dependencies import get_current_user

router = APIRouter()


# ─── Schémas de requête ───────────────────────────────────────────────────────

class RegisterRequest(BaseModel):
    username: str
    email: EmailStr
    password: str
    confirmPassword: Optional[str] = None


class LoginRequest(BaseModel):
    email: EmailStr
    password: str


class RefreshTokenRequest(BaseModel):
    refreshToken: str


# ─── Routes ───────────────────────────────────────────────────────────────────

@router.post("/register", status_code=status.HTTP_201_CREATED)
async def register(payload: RegisterRequest, db: Session = Depends(get_db)):
    """Inscription d'un nouvel utilisateur."""
    if payload.confirmPassword and payload.password != payload.confirmPassword:
        raise HTTPException(400, detail={"message": "Les mots de passe ne correspondent pas"})

    if await crud.get_user_by_username(db, payload.username):
        raise HTTPException(400, detail={"message": "Nom d'utilisateur déjà utilisé"})
    if await crud.get_user_by_email(db, payload.email):
        raise HTTPException(400, detail={"message": "Email déjà utilisé"})

    user = await crud.create_user(db, UserCreate(username=payload.username, email=payload.email, password=payload.password))
    return {"success": True, "data": {"user": UserSchema.model_validate(user, from_attributes=True)}}


@router.post("/login")
async def login(payload: LoginRequest, db: Session = Depends(get_db)):
    """Connexion – retourne un access token JWT."""
    user = await crud.get_user_by_email(db, payload.email)
    provided_hash = hashlib.sha256(payload.password.encode()).hexdigest()

    if not user or user.hashed_password != provided_hash:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, detail={"message": "Identifiants invalides"})

    token = create_access_token({"sub": user.id})

    return {
        "success": True,
        "data": {
            "user": UserSchema.model_validate(user, from_attributes=True),
            "accessToken": token,
            "refreshToken": token,  # même token pour simplifier
        },
    }


@router.post("/logout")
async def logout():
    """Déconnexion (côté serveur sans état, le client supprime le token)."""
    return {"success": True, "data": {"message": "Déconnecté avec succès"}}


@router.get("/me")
async def get_me(current_user: models.User = Depends(get_current_user)):
    """Retourne les informations de l'utilisateur connecté."""
    return {"success": True, "data": {"user": UserSchema.model_validate(current_user, from_attributes=True)}}


@router.post("/refresh-token")
async def refresh_token(payload: RefreshTokenRequest, db: Session = Depends(get_db)):
    """Renouvelle le token d'accès."""
    decoded = decode_token(payload.refreshToken)
    if not decoded:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, detail={"message": "Token invalide ou expiré"})

    user_id: Optional[str] = decoded.get("sub")
    if not user_id:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, detail={"message": "Token invalide"})

    user = await crud.get_user(db, user_id=user_id)
    if not user:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, detail={"message": "Utilisateur introuvable"})

    new_token = create_access_token({"sub": user.id})
    return {"success": True, "data": {"accessToken": new_token, "refreshToken": new_token}}
