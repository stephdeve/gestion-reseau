"""
Endpoints utilisateurs : /api/users/...
"""
from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import EmailStr
from sqlalchemy.orm import Session

from ...database import get_db
from ... import crud, models
from ...dependencies import get_current_user
from ...schemas.user import User as UserSchema

router = APIRouter()


@router.get("/search")
async def search_users(
    q: str,
    skip: int = 0,
    limit: int = 10,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    """Recherche d'utilisateurs par nom/email – exclut l'utilisateur courant."""
    users = await crud.search_users(db, q=q, skip=skip, limit=limit)
    users = [u for u in users if u.id != current_user.id]
    return {
        "success": True,
        "data": {"users": [UserSchema.model_validate(u, from_attributes=True) for u in users]},
    }


@router.get("/by-email")
async def get_user_by_email(
    email: EmailStr,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    """Retourne un utilisateur par son email."""
    user = await crud.get_user_by_email(db, email)
    if not user:
        raise HTTPException(status.HTTP_404_NOT_FOUND, detail={"message": "Utilisateur non trouvé"})
    return {"success": True, "data": {"user": UserSchema.model_validate(user, from_attributes=True)}}


@router.get("/{user_id}")
async def get_user(
    user_id: str,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    """Retourne un utilisateur par son ID."""
    user = await crud.get_user(db, user_id)
    if not user:
        raise HTTPException(status.HTTP_404_NOT_FOUND, detail={"message": "Utilisateur non trouvé"})
    return {"success": True, "data": {"user": UserSchema.model_validate(user, from_attributes=True)}}


@router.put("/me")
async def update_me(
    update_data: dict,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    """Met à jour le profil de l'utilisateur connecté."""
    from ...schemas.user import UserUpdate
    updated = await crud.update_user(db, current_user.id, UserUpdate(**update_data))
    return {"success": True, "data": {"user": UserSchema.model_validate(updated, from_attributes=True)}}
