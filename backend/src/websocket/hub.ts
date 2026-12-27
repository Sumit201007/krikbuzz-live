import http from 'node:http';
import { WebSocketServer, WebSocket } from 'ws';
import { URL } from 'node:url';
import { prisma } from '../config/prisma.js';
import { redisManager } from '../config/redis.js';
import { env } from '../config/env.js';
import { verifyToken, type AuthUser } from '../middleware/auth.js';

interface ClientMeta {
  ws: WebSocket;
  matchId: string;
  user?: AuthUser;
  lastSentSeq: number;
  isAlive: boolean;
}

export type WsBroadcastEvent =
  | { type: 'ball'; seq: number; matchId: string; ball: Record<string, unknown> }
  | { type: 'commentary_update'; matchId: string; ballId: string; seq: number; aiCommentary: string }
  | { type: 'scoreboard'; matchId: string; scoreboard: Record<string, unknown> }
  | { type: 'chat'; matchId: string; message: Record<string, unknown> }
  | { type: 'notification'; matchId: string; event: string; title: string; body: string }
  | { type: 'prediction_scored'; matchId: string; innings: number; over: number; actualRuns: number; bucket: string }
  | { type: 'innings_summary'; matchId: string; inningsNumber: number; summary: Record<string, unknown> }
  | { type: 'match_reset'; matchId: string };

const PUBSUB_CHANNEL = 'krikbuzz:ws:events';

class WebSocketHub {
  private wss: WebSocketServer | null = null;
  private rooms = new Map<string, Set<ClientMeta>>();
  private heartbeatInterval: NodeJS.Timeout | null = null;
  private subscribed = false;

  attach(server: http.Server): void {
    this.wss = new WebSocketServer({ server, path: '/ws' });

    if (!this.subscribed) {
      this.subscribed = true;
      void redisManager.subscribe(PUBSUB_CHANNEL, (_channel, raw) => {
        try {
          const event = JSON.parse(raw) as WsBroadcastEvent;
          this.fanoutLocal(event);
        } catch (err) {
          console.error('[WS] Failed to parse Pub/Sub message:', err);
        }
      });
    }

    this.wss.on('connection', (ws, req) => {
      void this.handleConnection(ws, req);
    });

    this.heartbeatInterval = setInterval(() => {
      for (const clients of this.rooms.values()) {
        for (const client of clients) {
          if (!client.isAlive) {
            client.ws.terminate();
            clients.delete(client);
            continue;
          }
          client.isAlive = false;
          if (client.ws.readyState === WebSocket.OPEN) {
            client.ws.ping();
          }
        }
      }
    }, 30_000);

    console.log(`[WS] WebSocket Hub attached at /ws (instance=${env.INSTANCE_ID})`);
  }

  private async handleConnection(ws: WebSocket, req: http.IncomingMessage): Promise<void> {
    const parsedUrl = new URL(req.url ?? '/ws', `http://${req.headers.host ?? 'localhost'}`);
    const matchId = parsedUrl.searchParams.get('matchId')?.trim() || env.DEMO_MATCH_ID;
    const sinceParam = parsedUrl.searchParams.get('since');
    const sinceSeq = sinceParam !== null && !Number.isNaN(Number(sinceParam)) ? Math.max(0, Math.floor(Number(sinceParam))) : null;
    const token = parsedUrl.searchParams.get('token');

    let user: AuthUser | undefined;
    if (token) {
      try {
        user = verifyToken(token);
      } catch {
        // Optional auth for public match watching
      }
    }

    const client: ClientMeta = {
      ws,
      matchId,
      user,
      lastSentSeq: sinceSeq ?? 0,
      isAlive: true,
    };

    ws.on('pong', () => {
      client.isAlive = true;
    });

    let room = this.rooms.get(matchId);
    if (!room) {
      room = new Set();
      this.rooms.set(matchId, room);
    }
    room.add(client);

    ws.on('close', () => {
      room?.delete(client);
      if (room && room.size === 0) this.rooms.delete(matchId);
    });

    ws.on('error', () => {
      room?.delete(client);
    });

    // Send connected handshake
    this.safeSend(ws, {
      type: 'connected',
      matchId,
      instance: env.INSTANCE_ID,
      since: sinceSeq,
      timestamp: new Date().toISOString(),
    });

    // Replay missed balls strictly in ascending seq order when `since` is supplied
    if (sinceSeq !== null) {
      try {
        const missedBalls = await prisma.ball.findMany({
          where: { matchId, seq: { gt: sinceSeq } },
          orderBy: { seq: 'asc' },
          include: {
            batter: { select: { id: true, name: true } },
            bowler: { select: { id: true, name: true } },
            dismissedPlayer: { select: { id: true, name: true } },
          },
          take: 500,
        });

        for (const ball of missedBalls) {
          if (ws.readyState !== WebSocket.OPEN) break;
          if (ball.seq > client.lastSentSeq) {
            this.safeSend(ws, {
              type: 'ball',
              seq: ball.seq,
              matchId,
              ball: serializeBall(ball),
              replay: true,
            });
            client.lastSentSeq = ball.seq;
          }
        }
      } catch (err) {
        console.error('[WS] Error replaying missed balls:', err);
      }
    }

    ws.on('message', (raw) => {
      try {
        const msg = JSON.parse(raw.toString()) as { type?: string; since?: number };
        if (msg.type === 'ping') {
          this.safeSend(ws, { type: 'pong', timestamp: Date.now() });
        }
      } catch {
        // Ignore malformed client frames
      }
    });
  }

  async publish(event: WsBroadcastEvent): Promise<void> {
    await redisManager.publish(PUBSUB_CHANNEL, event);
  }

  private fanoutLocal(event: WsBroadcastEvent): void {
    const room = this.rooms.get(event.matchId);
    if (!room || room.size === 0) return;

    const payload = JSON.stringify(event);
    for (const client of room) {
      if (client.ws.readyState !== WebSocket.OPEN) continue;

      if (event.type === 'ball') {
        // Never duplicate a ball that was already replayed/sent to this client
        if (event.seq <= client.lastSentSeq) continue;
        client.lastSentSeq = event.seq;
      }

      try {
        client.ws.send(payload);
      } catch {
        room.delete(client);
      }
    }
  }

  private safeSend(ws: WebSocket, data: unknown): void {
    if (ws.readyState === WebSocket.OPEN) {
      try {
        ws.send(JSON.stringify(data));
      } catch {
        // Socket closing
      }
    }
  }

  getConnectionStats(): { totalClients: number; rooms: Record<string, number> } {
    const rooms: Record<string, number> = {};
    let totalClients = 0;
    for (const [matchId, set] of this.rooms.entries()) {
      rooms[matchId] = set.size;
      totalClients += set.size;
    }
    return { totalClients, rooms };
  }

  shutdown(): void {
    if (this.heartbeatInterval) clearInterval(this.heartbeatInterval);
    this.wss?.close();
    this.rooms.clear();
  }
}

export function serializeBall(ball: {
  id: string;
  matchId: string;
  inningsId: string;
  seq: number;
  inningsNumber: number;
  over: number;
  ballInOver: number;
  isLegal: boolean;
  runsOffBat: number;
  extraRuns: number;
  totalRuns: number;
  extraType: string;
  isWicket: boolean;
  wicketType: string | null;
  batterId: string;
  bowlerId: string;
  dismissedPlayerId: string | null;
  commentary: string;
  aiCommentaryText: string | null;
  timestamp: Date;
  batter?: { id: string; name: string };
  bowler?: { id: string; name: string };
  dismissedPlayer?: { id: string; name: string } | null;
}): Record<string, unknown> {
  return {
    id: ball.id,
    matchId: ball.matchId,
    inningsId: ball.inningsId,
    seq: ball.seq,
    innings: ball.inningsNumber,
    inningsNumber: ball.inningsNumber,
    over: ball.over,
    overNumber: ball.over + 1,
    ballInOver: ball.ballInOver,
    label: `${ball.over}.${ball.ballInOver}`,
    isLegal: ball.isLegal,
    runsOffBat: ball.runsOffBat,
    extraRuns: ball.extraRuns,
    runs: ball.totalRuns,
    totalRuns: ball.totalRuns,
    extraType: ball.extraType,
    isWicket: ball.isWicket,
    wicketType: ball.wicketType,
    batterId: ball.batterId,
    bowlerId: ball.bowlerId,
    dismissedPlayerId: ball.dismissedPlayerId,
    batter: ball.batter?.name ?? 'Batter',
    bowler: ball.bowler?.name ?? 'Bowler',
    batterObj: ball.batter,
    bowlerObj: ball.bowler,
    dismissedPlayer: ball.dismissedPlayer?.name ?? null,
    commentary: ball.aiCommentaryText || ball.commentary,
    baseCommentary: ball.commentary,
    aiCommentary: ball.aiCommentaryText,
    timestamp: ball.timestamp instanceof Date ? ball.timestamp.toISOString() : ball.timestamp,
  };
}

export const wsHub = new WebSocketHub();
