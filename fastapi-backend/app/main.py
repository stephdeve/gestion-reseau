"""
Point d'entrée principal du backend FastAPI.
Remplace entièrement Spring Boot.
"""
import os
import logging
import asyncio
from contextlib import asynccontextmanager
from datetime import datetime
from pathlib import Path
from typing import Dict, List

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from dotenv import load_dotenv
import socketio

from .database import init_db, get_db_ctx
from . import crud, models
from .seed import seed_admin_user
from .schemas import MessageCreate
from .api import api_router
from .auth_utils import get_current_user_ws
from .mikrotik_service import MikrotikService
from .api.endpoints.alerts import _notify_admins

# ─── Logging ─────────────────────────────────────────────────────────────────
logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s  %(name)s  %(levelname)s  %(message)s",
    handlers=[logging.StreamHandler()],
)
logger = logging.getLogger(__name__)

# ─── Env ─────────────────────────────────────────────────────────────────────
load_dotenv()

# ─── Lifespan ────────────────────────────────────────────────────────────────
@asynccontextmanager
async def lifespan(app: FastAPI):
    init_db()
    logger.info("Base de données initialisée.")
    try:
        seed_admin_user()
        logger.info("Seed admin exécuté.")
    except Exception:
        logger.exception("Seed admin: erreur")
    stop_event = asyncio.Event()

    async def _supervision_loop():
        interval = int(os.getenv("ALERTS_INTERVAL_SECONDS", "60"))
        cpu_threshold = int(os.getenv("ALERTS_CPU_THRESHOLD", "80"))
        intrusion_window_seconds = int(os.getenv("ALERTS_INTRUSION_WINDOW_SECONDS", "120"))
        while not stop_event.is_set():
            try:
                with get_db_ctx() as db:
                    routers = db.query(models.RouterConfig).all()
                    # fallback single-router mode
                    if not routers:
                        routers = [None]

                    for r in routers:
                        router_id = str(r.id) if r is not None else None
                        svc = MikrotikService(router_id=r.id, db=db) if r is not None else MikrotikService()

                        # 1) Router down: treat exceptions as down
                        try:
                            status = svc.get_router_status()
                            if str(status.get("online", True)).lower() == "false":
                                raise RuntimeError("offline")
                        except Exception:
                            if not await crud.alert_exists_recent(db, router_id=router_id, alert_type=models.AlertType.ROUTER_DOWN, seconds=300):
                                a = await crud.create_alert(
                                    db,
                                    router_id=router_id,
                                    alert_type=models.AlertType.ROUTER_DOWN,
                                    severity=models.AlertSeverity.CRITICAL,
                                    title="Routeur indisponible",
                                    message=f"Le routeur MikroTik ({router_id or 'default'}) ne répond pas.",
                                )
                                await _notify_admins(db, title=a.title, content=a.message)
                            continue

                        # 2) CPU high
                        try:
                            snap = svc.get_monitoring_snapshot()
                            cpu = snap.get("system", {}).get("cpu_load")
                            cpu_n = int(cpu) if cpu is not None else 0
                            if cpu_n >= cpu_threshold:
                                if not await crud.alert_exists_recent(db, router_id=router_id, alert_type=models.AlertType.CPU_HIGH, seconds=300):
                                    a = await crud.create_alert(
                                        db,
                                        router_id=router_id,
                                        alert_type=models.AlertType.CPU_HIGH,
                                        severity=models.AlertSeverity.WARNING,
                                        title="CPU élevé",
                                        message=f"CPU {cpu_n}% sur le routeur ({router_id or 'default'}). Seuil: {cpu_threshold}%.",
                                    )
                                    await _notify_admins(db, title=a.title, content=a.message)
                        except Exception:
                            pass

                        # 3) Intrusion attempts via logs
                        try:
                            logs = svc.list_logs(topics_any=["firewall", "account", "login", "auth", "ssh"], limit=50)
                            suspicious = []
                            for it in logs:
                                msg = str(it.get("message", ""))
                                topics = str(it.get("topics", ""))
                                if any(k in msg.lower() for k in ["login failure", "failed", "invalid", "auth failure", "bruteforce"]) or "firewall" in topics.lower():
                                    suspicious.append(f"[{it.get('time','')} {topics}] {msg}")
                            if suspicious:
                                if not await crud.alert_exists_recent(db, router_id=router_id, alert_type=models.AlertType.INTRUSION, seconds=intrusion_window_seconds):
                                    a = await crud.create_alert(
                                        db,
                                        router_id=router_id,
                                        alert_type=models.AlertType.INTRUSION,
                                        severity=models.AlertSeverity.CRITICAL,
                                        title="Tentative d'intrusion détectée",
                                        message="\n".join(suspicious[:10]),
                                    )
                                    await _notify_admins(db, title=a.title, content=a.message)
                        except Exception:
                            pass

            except Exception:
                logger.exception("Supervision loop: erreur")

            try:
                await asyncio.wait_for(stop_event.wait(), timeout=interval)
            except asyncio.TimeoutError:
                pass

    task = asyncio.create_task(_supervision_loop())

    yield

    stop_event.set()
    try:
        await asyncio.wait_for(task, timeout=5)
    except Exception:
        task.cancel()
    logger.info("Arrêt du serveur.")


# ─── FastAPI app ──────────────────────────────────────────────────────────────
app = FastAPI(
    title="Network Manager API",
    description="Backend FastAPI – gestion réseau + messagerie temps réel",
    version="2.0.0",
    docs_url="/docs",
    redoc_url="/redoc",
    lifespan=lifespan,
)

# ─── CORS ─────────────────────────────────────────────────────────────────────
ALLOW_ALL_ORIGINS = os.getenv("ALLOW_ALL_ORIGINS", "false").lower() == "true"
_origins_raw = os.getenv(
    "ALLOWED_ORIGINS",
    "http://localhost:5173,http://localhost:5174,http://localhost:3000,http://127.0.0.1:5173,http://127.0.0.1:5174",
)
ALLOWED_ORIGINS = [o.strip() for o in _origins_raw.split(",") if o.strip()]

_cors_allow_origins = ["*"] if ALLOW_ALL_ORIGINS else ALLOWED_ORIGINS
_cors_allow_credentials = False if ALLOW_ALL_ORIGINS else True

app.add_middleware(
    CORSMiddleware,
    allow_origins=_cors_allow_origins,
    allow_credentials=_cors_allow_credentials,
    allow_methods=["*"],
    allow_headers=["*"],
)

# ─── Static uploads ────────────────────────────────────────────────────────────
UPLOAD_DIR = Path(os.getenv("UPLOAD_DIR", "./uploads")).resolve()
UPLOAD_DIR.mkdir(parents=True, exist_ok=True)
app.mount("/uploads", StaticFiles(directory=str(UPLOAD_DIR)), name="uploads")

# ─── Include API router ───────────────────────────────────────────────────────
app.include_router(api_router)


@app.get("/api/health", tags=["health"])
async def health():
    return {"status": "ok", "timestamp": datetime.utcnow().isoformat()}


# ─── Socket.IO ────────────────────────────────────────────────────────────────
# Mapping sid → user_id pour la gestion de présence
_sid_to_user: Dict[str, str] = {}


async def _maybe_await(coro):
    import inspect
    if inspect.isawaitable(coro):
        return await coro
    return coro


def _room(conv_id: str) -> str:
    return f"conv:{conv_id}"


sio = socketio.AsyncServer(
    async_mode="asgi",
    cors_allowed_origins=ALLOWED_ORIGINS,
    logger=False,
    engineio_logger=False,
)


@sio.event
async def connect(sid, environ, auth):
    try:
        token = None
        if isinstance(auth, dict):
            token = auth.get("token") or auth.get("Authorization") or auth.get("authorization")
        if token and token.startswith("Bearer "):
            token = token[7:]

        if not token:
            logger.warning("Socket.IO: connexion refusée (pas de token) sid=%s", sid)
            return False  # refuse la connexion

        user = await get_current_user_ws(token)
        if not user:
            logger.warning("Socket.IO: token invalide sid=%s", sid)
            return False

        _sid_to_user[sid] = str(user.id)
        logger.info("Socket.IO: connecté sid=%s user=%s", sid, user.id)

        # Notifier tous que cet utilisateur est en ligne
        await _maybe_await(
            sio.emit("message", {"type": "user_online", "data": {"userId": str(user.id), "isOnline": True}})
        )

        # Envoyer la liste des utilisateurs en ligne au nouveau connecté
        online_ids = list({uid for uid in _sid_to_user.values()})
        await _maybe_await(
            sio.emit("message", {"type": "user_online_batch", "data": {"userIds": online_ids}}, room=sid)
        )

        # Rejoindre automatiquement les rooms de ses conversations
        with get_db_ctx() as db:
            convs = await crud.get_user_conversations(db, user_id=str(user.id), skip=0, limit=500)
            for conv in convs:
                await _maybe_await(sio.enter_room(sid, _room(str(conv.id))))

    except Exception:
        logger.exception("Socket.IO: erreur dans connect()")
        return False


@sio.event
async def disconnect(sid):
    uid = _sid_to_user.pop(sid, None)
    if uid:
        logger.info("Socket.IO: déconnecté sid=%s user=%s", sid, uid)
        await _maybe_await(
            sio.emit(
                "message",
                {"type": "user_online", "data": {"userId": uid, "isOnline": False, "lastSeen": datetime.utcnow().isoformat()}},
            )
        )


@sio.event
async def join(sid, data):
    """Client rejoint la room d'une conversation."""
    conv_id = (data or {}).get("conversationId") or (data or {}).get("conversation_id")
    if conv_id:
        await _maybe_await(sio.enter_room(sid, _room(str(conv_id))))


@sio.event
async def leave(sid, data):
    """Client quitte la room d'une conversation."""
    conv_id = (data or {}).get("conversationId") or (data or {}).get("conversation_id")
    if conv_id:
        await _maybe_await(sio.leave_room(sid, _room(str(conv_id))))


@sio.event
async def message(sid, payload):
    """
    Envoi d'un message via Socket.IO.
    payload: { type: "message", data: { conversationId, content, type?, replyToId?, metadata? } }
    """
    try:
        d = (payload or {}).get("data", {}) if isinstance(payload, dict) else {}
        conv_id = d.get("conversationId") or d.get("conversation_id")
        sender_id = _sid_to_user.get(sid) or d.get("senderId")

        if not conv_id or not sender_id:
            return

        saved = None
        with get_db_ctx() as db:
            participant = await crud.get_participant(db, conversation_id=str(conv_id), user_id=str(sender_id))
            if participant:
                msg_create = MessageCreate(
                    conversation_id=str(conv_id),
                    content=d.get("content", ""),
                    message_type=d.get("type", "text"),
                    reply_to_id=d.get("replyToId"),
                    metadata=d.get("metadata") or {},
                )
                saved = await crud.create_message(db=db, message=msg_create, sender_id=str(sender_id))
                await crud.update_conversation_last_activity(db, str(conv_id))

        if saved is None:
            return

        md = saved.to_dict()
        out = {
            "type": "message",
            "data": {
                "id": md["id"],
                "conversationId": md["conversation_id"],
                "senderId": md["sender_id"],
                "content": md["content"],
                "type": md["message_type"],
                "status": md["status"],
                "metadata": md.get("metadata") or {},
                "replyToId": md.get("reply_to_id"),
                "createdAt": md["created_at"],
                "updatedAt": md["updated_at"],
            },
        }

        # Diffuser dans la room de la conversation (sauf l'émetteur)
        await _maybe_await(sio.emit("message", out, room=_room(str(conv_id)), skip_sid=sid))

        # Accusé de réception à l'émetteur
        await _maybe_await(sio.emit("message", {**out, "type": "message_ack"}, room=sid))

    except Exception:
        logger.exception("Socket.IO: erreur dans message()")


@sio.event
async def typing(sid, payload):
    """Diffuse un indicateur de frappe dans la room de la conversation."""
    try:
        d = (payload or {}).get("data", {}) if isinstance(payload, dict) else payload or {}
        conv_id = d.get("conversationId") or d.get("conversation_id")
        if not conv_id:
            return
        uid = _sid_to_user.get(sid) or d.get("userId")
        out = {
            "type": "typing",
            "data": {
                "conversationId": str(conv_id),
                "userId": uid,
                "isTyping": d.get("isTyping", True),
            },
        }
        await _maybe_await(sio.emit("message", out, room=_room(str(conv_id)), skip_sid=sid))
    except Exception:
        logger.exception("Socket.IO: erreur dans typing()")


@sio.event
async def read(sid, payload):
    """Diffuse un accusé de lecture."""
    try:
        d = (payload or {}).get("data", {}) if isinstance(payload, dict) else payload or {}
        conv_id = d.get("conversationId") or d.get("conversation_id")
        if not conv_id:
            return
        out = {"type": "read_receipt", "data": d}
        await _maybe_await(sio.emit("message", out, room=_room(str(conv_id)), skip_sid=sid))
    except Exception:
        logger.exception("Socket.IO: erreur dans read()")


# Wrapper ASGI final : Socket.IO + FastAPI
asgi_app = socketio.ASGIApp(sio, other_asgi_app=app)

if __name__ == "__main__":
    import uvicorn
    port = int(os.getenv("PORT", 8000))
    uvicorn.run("app.main:asgi_app", host="0.0.0.0", port=port, reload=True)
