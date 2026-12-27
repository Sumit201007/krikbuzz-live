'use client';

import React, { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { MessageSquare, Send, ShieldAlert } from 'lucide-react';
import { apiFetch, ApiError } from '@/services/api';
import { useAuth } from '@/hooks/useAuth';
import { useToast } from '@/hooks/useToast';
import { formatTime } from '@/lib/utils';
import type { ChatMsg } from '@/types';

export function FanChatPanel({
  matchId,
  incomingMessage,
}: {
  matchId: string;
  incomingMessage?: ChatMsg | null;
}) {
  const { user } = useAuth();
  const { toast } = useToast();
  const [messages, setMessages] = useState<ChatMsg[]>([]);
  const [text, setText] = useState('');
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [moderationError, setModerationError] = useState<string | null>(null);
  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const load = async () => {
      try {
        const res = await apiFetch<{ messages: ChatMsg[] }>(`/api/matches/${matchId}/chat`);
        setMessages(res.messages);
      } finally {
        setLoading(false);
      }
    };
    void load();
  }, [matchId]);

  useEffect(() => {
    if (!incomingMessage) return;
    setMessages((prev) => {
      if (prev.some((m) => m.id === incomingMessage.id)) return prev;
      return [...prev, incomingMessage];
    });
  }, [incomingMessage]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length]);

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = text.trim();
    if (!trimmed || !user) return;
    setSending(true);
    setModerationError(null);
    try {
      const res = await apiFetch<{ message: ChatMsg }>(`/api/matches/${matchId}/chat`, {
        method: 'POST',
        body: JSON.stringify({ text: trimmed }),
      });
      setMessages((prev) => (prev.some((m) => m.id === res.message.id) ? prev : [...prev, res.message]));
      setText('');
    } catch (err) {
      if (err instanceof ApiError) {
        if (err.status === 422) {
          setModerationError(err.reason || err.message || 'Message blocked by AI moderation.');
        } else {
          toast('Could not send message', err.message, 'error');
        }
      } else {
        toast('Error', 'Failed to send message', 'error');
      }
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="card-surface flex flex-col h-[500px] overflow-hidden">
      <div className="px-4 py-3 border-b border-slate-200 dark:border-navy-800 flex items-center justify-between">
        <div className="flex items-center gap-2 font-bold text-sm">
          <MessageSquare className="h-4 w-4 text-cricket-600" />
          Live Fan Chat
        </div>
        <span className="text-[10px] font-medium text-slate-400">
          AI Moderated • Max 5 msgs / 10s
        </span>
      </div>

      <div className="flex-1 overflow-y-auto p-4 space-y-3">
        {loading ? (
          <div className="text-xs text-slate-400 text-center py-8">Loading chat history...</div>
        ) : messages.length === 0 ? (
          <div className="text-xs text-slate-400 text-center py-12">
            No messages yet. Kick off the conversation!
          </div>
        ) : (
          messages.map((m) => {
            const mine = user?.id === m.userId;
            return (
              <div key={m.id} className={`flex flex-col ${mine ? 'items-end' : 'items-start'}`}>
                <div className="flex items-center gap-1.5 text-[10px] text-slate-400 mb-0.5 px-1">
                  <span className="font-semibold text-slate-600 dark:text-slate-300">
                    {m.username}
                  </span>
                  {m.userRole === 'ADMIN' && (
                    <span className="px-1 rounded bg-accent-600 text-white text-[9px] font-bold">
                      ADMIN
                    </span>
                  )}
                  <span>{formatTime(m.createdAt)}</span>
                </div>
                <div
                  className={`max-w-[80%] rounded-2xl px-3.5 py-2 text-xs leading-relaxed ${
                    mine
                      ? 'bg-cricket-600 text-white rounded-br-sm'
                      : 'bg-slate-100 dark:bg-navy-800 text-slate-800 dark:text-slate-100 rounded-bl-sm'
                  }`}
                >
                  {m.text}
                </div>
              </div>
            );
          })
        )}
        <div ref={bottomRef} />
      </div>

      {moderationError && (
        <div className="mx-3 mb-2 px-3 py-2 rounded-lg bg-red-50 dark:bg-red-900/30 border border-red-200 dark:border-red-800 text-xs text-red-700 dark:text-red-300 flex items-start gap-2">
          <ShieldAlert className="h-4 w-4 shrink-0 mt-0.5" />
          <span>{moderationError}</span>
        </div>
      )}

      <div className="p-3 border-t border-slate-200 dark:border-navy-800">
        {!user ? (
          <div className="text-center text-xs text-slate-500 py-1">
            <Link href="/auth" className="text-cricket-600 font-semibold hover:underline">
              Sign in
            </Link>{' '}
            to join the live fan chat.
          </div>
        ) : (
          <form onSubmit={handleSend} className="flex items-center gap-2">
            <input
              type="text"
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder="React to the match..."
              maxLength={400}
              className="flex-1 rounded-lg border border-slate-300 dark:border-navy-700 bg-transparent px-3 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-cricket-600"
            />
            <button
              type="submit"
              disabled={sending || !text.trim()}
              aria-label="Send message"
              className="p-2 rounded-lg bg-cricket-600 hover:bg-cricket-700 disabled:opacity-50 text-white transition"
            >
              <Send className="h-4 w-4" />
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
