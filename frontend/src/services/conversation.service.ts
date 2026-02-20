import api from './auth.service';
import type { ApiResponse, Conversation, User, Participant } from '../types';

export const conversationService = {
  // Mappeurs backend -> frontend
  _mapUser(u: any): User {
    if (!u) {
      // Valeurs minimales pour éviter les crashs
      return {
        id: '',
        username: 'Utilisateur',
        email: '',
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      } as User;
    }
    return {
      id: u.id,
      username: u.username,
      email: u.email,
      firstName: u.first_name,
      lastName: u.last_name,
      avatar: u.avatar ?? u.avatar_url,
      isOnline: u.is_online,
      lastSeen: u.last_seen,
      createdAt: u.created_at,
      updatedAt: u.updated_at,
    } as User;
  },

  _mapParticipant(p: any): Participant {
    return {
      id: p.id,
      userId: p.user_id,
      conversationId: p.conversation_id,
      user: conversationService._mapUser(p.user),
      lastReadMessageId: p.last_read_message_id,
      isAdmin: p.is_admin,
      joinedAt: p.joined_at,
      leftAt: p.left_at,
    } as Participant;
  },

  _mapConversation(c: any): Conversation {
    const participants = Array.isArray(c?.participants)
      ? c.participants.map((p: any) => conversationService._mapParticipant(p))
      : [];
    return {
      id: c.id,
      name: c.name ?? undefined,
      isGroup: !!(c.is_group ?? c.isGroup),
      participants,
      lastMessage: undefined,
      unreadCount: c.unread_count ?? 0,
      createdAt: c.created_at,
      updatedAt: c.updated_at,
    } as Conversation;
  },

  async searchUsers(q: string, limit = 10) {
    const res = await api.get<ApiResponse<{ users: any[] }>>('/users/search', { params: { q, limit } });
    if (res.data?.success && res.data.data) {
      return (res.data.data.users || []).map((u: any) => conversationService._mapUser(u));
    }
    return [] as User[];
  },

  async findUserByEmail(email: string): Promise<User> {
    const res = await api.get<ApiResponse<{ user: any }>>('/users/by-email', { params: { email } });
    if (res.data?.success && res.data.data?.user) return conversationService._mapUser(res.data.data.user);
    throw new Error(res.data?.error?.message || 'Utilisateur introuvable');
  },

  async createDirectConversation(targetUserId: string): Promise<Conversation> {
    const payload = {
      name: null,
      is_group: false,
      participants: [
        { user_id: targetUserId },
      ],
    };
    const res = await api.post<ApiResponse<Conversation>>('/conversations/', payload);
    if (res.data?.success && res.data.data) return res.data.data as unknown as Conversation;
    // certains endpoints renvoient directement la ressource
    if ((res.status === 200 || res.status === 201) && (res.data as any)?.id) {
      return res.data as unknown as Conversation;
    }
    throw new Error(res.data?.error?.message || 'Échec de création de la conversation');
  },

  async createGroupConversation(name: string, participantIds: string[]): Promise<Conversation> {
    const payload = {
      name,
      is_group: true,
      participants: participantIds.map((id) => ({ user_id: id })),
    };
    const res = await api.post<ApiResponse<Conversation>>('/conversations/', payload);
    if (res.data?.success && res.data.data) return res.data.data as unknown as Conversation;
    if ((res.status === 200 || res.status === 201) && (res.data as any)?.id) {
      return res.data as unknown as Conversation;
    }
    throw new Error(res.data?.error?.message || 'Échec de création du groupe');
  },

  async getConversation(conversationId: string): Promise<Conversation> {
    const res = await api.get(`/conversations/${conversationId}`);
    // L'API peut renvoyer directement la ressource (response_model) ou l'envelopper
    const raw = (res.data && (res.data.data ?? res.data)) as any;
    return conversationService._mapConversation(raw);
  },

  async listConversations(skip = 0, limit = 100): Promise<Conversation[]> {
    const res = await api.get(`/conversations/`, { params: { skip, limit } });
    const raw = (res.data && (res.data.data ?? res.data)) as any;
    const list = Array.isArray(raw) ? raw : [];
    const mapped: Conversation[] = list.map((c: any) => conversationService._mapConversation(c));

    // Dédupliquer les conversations 1:1 (conserver la plus récente pour une paire d'utilisateurs)
    const byKey = new Map<string, Conversation>();
    for (const conv of mapped) {
      let key = conv.id;
      if (!conv.isGroup) {
        const ids = Array.isArray(conv.participants) ? conv.participants.map((p) => p.userId) : [];
        if (ids.length >= 2) {
          key = `dm:${[...ids].sort().slice(0, 2).join('|')}`;
        }
      }
      const prev = byKey.get(key);
      if (!prev) {
        byKey.set(key, conv);
      } else {
        const prevTime = new Date(prev.updatedAt || prev.createdAt || '').getTime();
        const curTime = new Date(conv.updatedAt || conv.createdAt || '').getTime();
        if (curTime >= prevTime) byKey.set(key, conv);
      }
    }
    return Array.from(byKey.values());
  },
};

export default conversationService;
