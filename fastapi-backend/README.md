# 🚀 Backend FastAPI — Réseau Manager

Backend **100% FastAPI** (Python) remplaçant Spring Boot.  
Inclut l'API REST + WebSocket temps réel via **Socket.IO**.

---

## 📁 Structure du projet

```
fastapi-backend/
├── app/
│   ├── main.py               ← Entrée ASGI (FastAPI + Socket.IO)
│   ├── database.py           ← Connexion SQLAlchemy (MySQL)
│   ├── auth_utils.py         ← JWT (création + décodage)
│   ├── dependencies.py       ← Dépendance get_current_user()
│   ├── crud.py               ← Toutes les opérations BDD
│   ├── models/
│   │   ├── base.py           ← Base + TimestampMixin
│   │   ├── user.py           ← User, UserPublicKey
│   │   ├── conversation.py   ← Conversation, Participant
│   │   └── message.py        ← Message, MessageType, MessageStatus
│   ├── schemas/
│   │   ├── user.py           ← Pydantic schemas utilisateurs
│   │   ├── message.py        ← Pydantic schemas messages
│   │   └── conversation.py   ← Pydantic schemas conversations
│   └── api/
│       ├── __init__.py       ← APIRouter principal
│       └── endpoints/
│           ├── auth.py       ← /api/auth/*
│           ├── users.py      ← /api/users/*
│           ├── conversations.py ← /api/conversations/*
│           └── messages.py   ← /api/messages/*
├── requirements.txt
├── Dockerfile
├── docker-compose.yml        ← DB + Backend + Frontend (sans Spring Boot)
├── .env.example
└── websocket.service.ts      ← Service Socket.IO côté frontend (remplace STOMP)
```

---

## ⚡ Démarrage rapide

### 1. Variables d'environnement

```bash
cp .env.example .env
# Éditer .env si nécessaire (JWT_SECRET, DATABASE_URL)
```

### 2. Avec Docker Compose (recommandé)

```bash
docker-compose up --build
```

- **Backend FastAPI** : http://localhost:8000  
- **API Docs (Swagger)** : http://localhost:8000/docs  
- **Frontend** : http://localhost:5173

### 3. Sans Docker (développement local)

```bash
# Base de données MySQL doit être démarrée
# Installer les dépendances
pip install -r requirements.txt

# Lancer le serveur
uvicorn app.main:asgi_app --host 0.0.0.0 --port 8000 --reload
```

---

## 🔌 API REST — Endpoints

### Auth — `/api/auth/`

| Méthode | URL | Description |
|---------|-----|-------------|
| POST | `/api/auth/register` | Inscription |
| POST | `/api/auth/login` | Connexion → JWT |
| POST | `/api/auth/logout` | Déconnexion |
| GET | `/api/auth/me` | Utilisateur connecté |
| POST | `/api/auth/refresh-token` | Renouvellement du token |

### Users — `/api/users/`

| Méthode | URL | Description |
|---------|-----|-------------|
| GET | `/api/users/search?q=...` | Recherche d'utilisateurs |
| GET | `/api/users/by-email?email=...` | Trouver par email |
| GET | `/api/users/{user_id}` | Profil utilisateur |
| PUT | `/api/users/me` | Mise à jour du profil |

### Conversations — `/api/conversations/`

| Méthode | URL | Description |
|---------|-----|-------------|
| POST | `/api/conversations/` | Créer une conversation |
| GET | `/api/conversations/` | Lister mes conversations |
| GET | `/api/conversations/{id}` | Détails d'une conversation |
| PUT | `/api/conversations/{id}` | Modifier (admin) |
| DELETE | `/api/conversations/{id}` | Supprimer (admin) |
| POST | `/api/conversations/{id}/participants` | Ajouter un participant |
| DELETE | `/api/conversations/{id}/participants/{uid}` | Retirer un participant |

### Messages — `/api/messages/`

| Méthode | URL | Description |
|---------|-----|-------------|
| GET | `/api/messages/{conversation_id}` | Historique des messages |
| POST | `/api/messages/send` | Envoyer via HTTP |
| POST | `/api/messages/upload` | Upload fichier/image |
| POST | `/api/messages/{id}/read` | Marquer comme lu |
| DELETE | `/api/messages/{id}` | Supprimer un message |

---

## 🔴 WebSocket — Socket.IO

### Connexion

```javascript
import { io } from 'socket.io-client';

const socket = io('http://localhost:8000', {
  auth: { token: `Bearer ${yourJwtToken}` },
  transports: ['websocket', 'polling'],
});
```

### Événements client → serveur

| Événement | Payload | Description |
|-----------|---------|-------------|
| `join` | `{ conversationId }` | Rejoindre une room |
| `leave` | `{ conversationId }` | Quitter une room |
| `message` | `{ data: { conversationId, content, type? } }` | Envoyer un message |
| `typing` | `{ data: { conversationId, isTyping } }` | Indicateur de frappe |
| `read` | `{ data: { messageId, conversationId } }` | Accusé de lecture |

### Événements serveur → client

Tous les événements sont émis sous le nom `"message"` avec un payload `{ type, data }` :

| type | data | Description |
|------|------|-------------|
| `message` | Objet message complet | Nouveau message reçu |
| `message_ack` | Objet message complet | Accusé de réception (envoyeur) |
| `typing` | `{ conversationId, userId, isTyping }` | Indicateur de frappe |
| `read_receipt` | `{ conversationId, messageId }` | Accusé de lecture |
| `user_online` | `{ userId, isOnline, lastSeen? }` | Changement de présence |
| `user_online_batch` | `{ userIds[] }` | Liste des utilisateurs en ligne |

---

## 🛠️ Frontend — Mise à jour requise

### 1. Fichier `.env` du frontend

Créer `messaging-service/frontend/.env` :
```env
VITE_API_URL=http://localhost:8000/api
VITE_WS_URL=http://localhost:8000
```

### 2. Remplacer `websocket.service.ts`

Copier `websocket.service.ts` fourni dans `messaging-service/frontend/src/services/`.  
Ce fichier remplace l'ancienne implémentation **STOMP/SockJS** par **Socket.IO**.

### 3. Supprimer les packages STOMP inutiles (optionnel)

```bash
cd messaging-service/frontend
npm uninstall @stomp/stompjs sockjs-client
npm install socket.io-client  # déjà probablement installé
```

---

## 🗄️ Base de données

Le schéma est créé automatiquement au démarrage (`init_db()` via SQLAlchemy).

Tables créées :
- `users` — Utilisateurs
- `user_public_keys` — Clés publiques (chiffrement)
- `conversations` — Conversations
- `participants` — Membres des conversations
- `messages` — Messages
- `message_read_by` — Suivi des lectures

---

## 🔐 Authentification

- **Algorithme** : `HS256`
- **Durée** : 7 jours (configurable via `ACCESS_TOKEN_EXPIRE_MINUTES`)
- **Mot de passe** : Haché en SHA-256 (compatible avec l'existant)
- **Header** : `Authorization: Bearer <token>`

---

## 🏥 Health check

```bash
curl http://localhost:8000/api/health
# {"status": "ok", "timestamp": "2026-02-19T..."}
```
