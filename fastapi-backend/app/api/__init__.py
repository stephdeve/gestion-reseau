from fastapi import APIRouter
from .endpoints import auth, users, conversations, messages, devices, network, mikrotik, routers, alerts

api_router = APIRouter()

api_router.include_router(auth.router,          prefix="/api/auth",          tags=["Auth"])
api_router.include_router(users.router,         prefix="/api/users",         tags=["Users"])
api_router.include_router(conversations.router, prefix="/api/conversations",  tags=["Conversations"])
api_router.include_router(messages.router,      prefix="/api/messages",       tags=["Messages"])
api_router.include_router(devices.router,       prefix="/api/v1/devices",     tags=["Devices"])
api_router.include_router(network.router,       prefix="/api/v1/network",     tags=["Network"])
api_router.include_router(mikrotik.router,      prefix="/api/v1/mikrotik",    tags=["MikroTik"])
api_router.include_router(routers.router,       prefix="/api/v1/routers",     tags=["Routers"])
api_router.include_router(alerts.router,        prefix="/api/v1/alerts",      tags=["Alerts"])
