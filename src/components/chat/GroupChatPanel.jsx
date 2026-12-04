'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { Send, MessageSquare, ChevronUp } from 'lucide-react';
import { apiFetch } from '@/lib/apiClient.js';
import { useAuth } from '@/components/layout/AuthProvider.jsx';
import { useToast } from '@/components/ui/ToastProvider.jsx';
import { Button } from '@/components/ui/Button.jsx';
import { VerifiedBadge } from '@/components/ui/Badge.jsx';

export function GroupChatPanel({ groupId }) {
  const { user } = useAuth();
  const { toast } = useToast();
  const [messages, setMessages] = useState([]);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [text, setText] = useState('');
  const [connectionMode, setConnectionMode] = useState('connecting');
  const bottomRef = useRef(null);

  const loadMessages = useCallback(
    async (targetPage = 1, prepend = false) => {
      try {
        const data = await apiFetch(`/api/groups/${groupId}/messages?page=${targetPage}&limit=25`);
        setTotalPages(data.pagination?.totalPages || 1);
        setMessages((prev) => {
          if (!prepend) return data.messages || [];
          const existingIds = new Set(prev.map((m) => m.id));
          const older = (data.messages || []).filter((m) => !existingIds.has(m.id));
          return [...older, ...prev];
        });
        await apiFetch(`/api/groups/${groupId}/read`, { method: 'POST' }).catch(() => null);
      } catch (err) {
        toast({ title: 'Could not load chat', message: err.message, type: 'error' });
      } finally {
        setLoading(false);
      }
    },
    [groupId, toast]
  );

  useEffect(() => {
    loadMessages(1, false);
  }, [loadMessages]);

  useEffect(() => {
    const appendIncoming = (msg) => {
      setMessages((prev) => {
        if (prev.some((m) => m.id === msg.id)) return prev;
        return [...prev, msg];
      });
      apiFetch(`/api/groups/${groupId}/read`, { method: 'POST' }).catch(() => null);
      setTimeout(() => bottomRef.current?.scrollIntoView({ behavior: 'smooth' }), 60);
    };

    const socketEnabled = process.env.NEXT_PUBLIC_ENABLE_SOCKET_IO === 'true';
    let socket = null;
    let evtSource = null;

    if (socketEnabled) {
      import('socket.io-client').then(({ io }) => {
        socket = io({ path: '/api/socket', withCredentials: true });
        socket.on('connect', () => {
          setConnectionMode('Socket.IO Live');
          socket.emit('group:join', groupId);
        });
        socket.on('group:message', appendIncoming);
        socket.on('connect_error', () => setConnectionMode('SSE Live'));
      });
    } else {
      evtSource = new EventSource(`/api/groups/${groupId}/stream`);
      evtSource.addEventListener('connected', () => setConnectionMode('SSE Live'));
      evtSource.addEventListener('message', (event) => {
        try {
          const parsed = JSON.parse(event.data);
          appendIncoming(parsed);
        } catch {
          // ignore malformed heartbeat
        }
      });
      evtSource.onerror = () => {
        setConnectionMode('Syncing');
      };
    }

    return () => {
      if (socket) socket.disconnect();
      if (evtSource) evtSource.close();
    };
  }, [groupId]);

  async function handleSend(e) {
    e.preventDefault();
    const trimmed = text.trim();
    if (!trimmed) return;
    setSending(true);
    try {
      const data = await apiFetch(`/api/groups/${groupId}/messages`, {
        method: 'POST',
        body: JSON.stringify({ content: trimmed }),
      });
      setText('');
      if (data?.message) {
        setMessages((prev) =>
          prev.some((m) => m.id === data.message.id) ? prev : [...prev, data.message]
        );
        setTimeout(() => bottomRef.current?.scrollIntoView({ behavior: 'smooth' }), 60);
      }
    } catch (err) {
      toast({ title: 'Message failed', message: err.message, type: 'error' });
    } finally {
      setSending(false);
    }
  }

  return (
    <div className="flex flex-col rounded-xl border border-slate-200 bg-white overflow-hidden">
      <div className="flex items-center justify-between border-b border-slate-200 bg-slate-50 px-4 py-3">
        <div className="flex items-center gap-2">
          <MessageSquare className="h-4 w-4 text-sky-600" />
          <span className="text-sm font-semibold text-slate-900">Confirmed Group Thread</span>
        </div>
        <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-medium text-emerald-700 border border-emerald-200">
          <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 animate-pulse" />
          {connectionMode}
        </span>
      </div>

      <div className="h-96 overflow-y-auto p-4 space-y-3 bg-slate-50/40">
        {page < totalPages && (
          <div className="text-center">
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                const nextPage = page + 1;
                setPage(nextPage);
                loadMessages(nextPage, true);
              }}
            >
              <ChevronUp className="h-3.5 w-3.5" />
              Load earlier messages
            </Button>
          </div>
        )}

        {loading ? (
          <p className="text-center text-sm text-slate-500 py-8">Loading messages...</p>
        ) : messages.length === 0 ? (
          <p className="text-center text-sm text-slate-500 py-8">
            No coordination messages yet. Say hello to your ride group!
          </p>
        ) : (
          messages.map((m) => {
            if (m.messageType === 'system') {
              return (
                <div key={m.id} className="text-center text-xs text-slate-500 py-1">
                  <span className="rounded-full bg-slate-100 px-3 py-1">{m.content}</span>
                </div>
              );
            }

            const isMe = user && String(m.sender?.id) === String(user.id);
            return (
              <div key={m.id} className={`flex flex-col ${isMe ? 'items-end' : 'items-start'}`}>
                <div className="mb-1 flex items-center gap-1.5 text-[11px] text-slate-500">
                  <span className="font-medium text-slate-700">{m.sender?.name || 'Rider'}</span>
                  {m.sender?.isVerified && <VerifiedBadge isVerified />}
                  <span>
                    {new Date(m.createdAt).toLocaleTimeString([], {
                      hour: '2-digit',
                      minute: '2-digit',
                    })}
                  </span>
                </div>
                <div
                  className={`max-w-[80%] rounded-2xl px-3.5 py-2 text-sm shadow-xs ${
                    isMe
                      ? 'bg-sky-600 text-white rounded-br-xs'
                      : 'bg-white border border-slate-200 text-slate-800 rounded-bl-xs'
                  }`}
                >
                  {m.content}
                </div>
              </div>
            );
          })
        )}
        <div ref={bottomRef} />
      </div>

      <form onSubmit={handleSend} className="flex items-center gap-2 border-t border-slate-200 bg-white p-3">
        <input
          type="text"
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="Coordinate pickup point, luggage, or cab details..."
          maxLength={1000}
          className="flex-1 rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-sky-500 focus:outline-none focus:ring-2 focus:ring-sky-500/20"
        />
        <Button type="submit" loading={sending} disabled={!text.trim()}>
          <Send className="h-4 w-4" />
          Send
        </Button>
      </form>
    </div>
  );
}
