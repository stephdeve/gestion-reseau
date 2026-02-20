import api from './auth.service';
import { API_BASE_URL } from '../config';
import type { Message as AppMessage } from '../types';

// Map backend snake_case message to frontend camelCase type
const API_ORIGIN = API_BASE_URL.replace(/\/?api\/?$/, '');

function toAbsoluteUrl(url?: string): string | undefined {
  if (!url) return url;
  if (url.startsWith('http://') || url.startsWith('https://')) return url;
  if (url.startsWith('/')) return `${API_ORIGIN}${url}`;
  return `${API_ORIGIN}/${url}`;
}

function mapApiMessage(m: any): AppMessage {
  return {
    id: m.id,
    conversationId: m.conversation_id,
    senderId: m.sender_id,
    content: m.content,
    type: m.message_type || 'text',
    status: m.status || 'sent',
    metadata: m.metadata ? { ...m.metadata, url: toAbsoluteUrl(m.metadata.url) } : undefined,
    replyToId: m.reply_to_id || undefined,
    createdAt: m.created_at,
    updatedAt: m.updated_at,
  } as AppMessage;
}

export const messagesService = {
  async fetchMessages(conversationId: string, skip = 0, limit = 50): Promise<AppMessage[]> {
    const res = await api.get(`/messages/${conversationId}`, { params: { skip, limit } });
    const data = Array.isArray(res.data) ? res.data : [];
    return data.map(mapApiMessage);
  },

  async uploadAttachment(
    file: File,
    onProgress?: (percent: number) => void
  ): Promise<{ url: string; name: string; size: number; type: string }> {
    const form = new FormData();
    form.append('file', file);
    const res = await api.post(`/messages/upload`, form, {
      headers: { 'Content-Type': 'multipart/form-data' },
      onUploadProgress: (evt) => {
        if (!onProgress || !evt.total) return;
        const percent = Math.round((evt.loaded * 100) / evt.total);
        onProgress(percent);
      },
    });
    const payload = res.data?.data || res.data;
    if (!payload?.url) throw new Error('Upload échoué');
    return {
      url: toAbsoluteUrl(payload.url)!,
      name: payload.name,
      size: payload.size,
      type: payload.type,
    };
  },
};

export default messagesService;
