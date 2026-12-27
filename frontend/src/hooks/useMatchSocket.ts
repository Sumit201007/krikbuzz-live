'use client';

import { useEffect, useRef, useState } from 'react';
import { WS_URL } from '@/services/api';
import type { BallData, ChatMsg } from '@/types';

export interface ScoreboardUpdate {
  matchId: string;
  inningsNumber: number;
  battingTeamShort: string;
  battingTeamName: string;
  bowlingTeamShort: string;
  totalRuns: number;
  wickets: number;
  legalBalls: number;
  overs: string;
  runRate: number;
  requiredRunRate: number | null;
  target: number | null;
  extrasTotal: number;
  statusText: string;
  lastSeq: number;
}

interface UseMatchSocketOptions {
  matchId: string;
  initialSeq: number;
  enabled?: boolean;
  onBall?: (ball: BallData, seq: number) => void;
  onCommentaryUpdate?: (ballId: string, text: string) => void;
  onScoreboard?: (sb: ScoreboardUpdate) => void;
  onChat?: (msg: ChatMsg) => void;
  onNotification?: (title: string, body: string, event: string) => void;
  onPredictionScored?: (innings: number, over: number, actualRuns: number, bucket: string) => void;
  onMatchReset?: () => void;
}

export function useMatchSocket(options: UseMatchSocketOptions) {
  const { matchId, initialSeq, enabled = true } = options;
  const [status, setStatus] = useState<'connecting' | 'connected' | 'reconnecting' | 'disconnected'>('connecting');
  const lastSeqRef = useRef<number>(initialSeq);
  const callbacksRef = useRef(options);
  callbacksRef.current = options;

  useEffect(() => {
    if (initialSeq > lastSeqRef.current) {
      lastSeqRef.current = initialSeq;
    }
  }, [initialSeq]);

  useEffect(() => {
    if (!enabled || !matchId) return;

    let active = true;
    let ws: WebSocket | null = null;
    let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
    let attempt = 0;

    const connect = () => {
      if (!active) return;
      setStatus(attempt === 0 ? 'connecting' : 'reconnecting');

      const token = typeof window !== 'undefined' ? localStorage.getItem('krikbuzz_token') : null;
      const params = new URLSearchParams({
        matchId,
        since: String(lastSeqRef.current),
      });
      if (token) params.set('token', token);

      ws = new WebSocket(`${WS_URL}?${params.toString()}`);

      ws.onopen = () => {
        if (!active) return;
        attempt = 0;
        setStatus('connected');
      };

      ws.onmessage = (evt) => {
        try {
          const data = JSON.parse(evt.data);
          if (data.type === 'ball' && data.ball) {
            const seq = Number(data.seq ?? data.ball.seq);
            if (seq > lastSeqRef.current) {
              lastSeqRef.current = seq;
              callbacksRef.current.onBall?.(data.ball as BallData, seq);
            }
          } else if (data.type === 'commentary_update') {
            callbacksRef.current.onCommentaryUpdate?.(data.ballId, data.aiCommentary);
          } else if (data.type === 'scoreboard' && data.scoreboard) {
            callbacksRef.current.onScoreboard?.(data.scoreboard as ScoreboardUpdate);
          } else if (data.type === 'chat' && data.message) {
            callbacksRef.current.onChat?.(data.message as ChatMsg);
          } else if (data.type === 'notification') {
            callbacksRef.current.onNotification?.(data.title, data.body, data.event);
          } else if (data.type === 'prediction_scored') {
            callbacksRef.current.onPredictionScored?.(data.innings, data.over, data.actualRuns, data.bucket);
          } else if (data.type === 'match_reset') {
            lastSeqRef.current = 0;
            callbacksRef.current.onMatchReset?.();
          }
        } catch {
          // Ignore malformed frames
        }
      };

      ws.onclose = () => {
        if (!active) return;
        setStatus('reconnecting');
        attempt += 1;
        const delay = Math.min(1000 * attempt, 5000);
        reconnectTimer = setTimeout(connect, delay);
      };

      ws.onerror = () => {
        ws?.close();
      };
    };

    connect();

    return () => {
      active = false;
      if (reconnectTimer) clearTimeout(reconnectTimer);
      ws?.close();
      setStatus('disconnected');
    };
  }, [matchId, enabled]);

  return { status, lastSeqRef };
}
