import { Redis } from 'ioredis';
import { EventEmitter } from 'node:events';
import { env } from './env.js';

export type PubSubHandler = (channel: string, message: string) => void;

class RedisManager {
  public client: Redis | null = null;
  public publisher: Redis | null = null;
  public subscriber: Redis | null = null;
  public isConnected = false;
  private localBus = new EventEmitter();
  private handlers = new Map<string, Set<PubSubHandler>>();
  private initialized = false;

  constructor() {
    this.localBus.setMaxListeners(200);
  }

  async init(): Promise<void> {
    if (this.initialized) return;
    this.initialized = true;

    if (!env.ENABLE_REDIS) {
      console.log('[Redis] Disabled via ENABLE_REDIS=false; using local in-memory Pub/Sub & cache fallback.');
      return;
    }

    try {
      const options = {
        maxRetriesPerRequest: 1,
        enableReadyCheck: true,
        lazyConnect: true,
        retryStrategy: (times: number) => (times > 3 ? null : Math.min(times * 300, 1500)),
      };

      const client = new Redis(env.REDIS_URL, options);
      const pub = new Redis(env.REDIS_URL, options);
      const sub = new Redis(env.REDIS_URL, options);

      const silence = (r: Redis) => {
        r.on('error', () => {
          // Handled via connection promise below
        });
      };
      silence(client);
      silence(pub);
      silence(sub);

      await Promise.all([client.connect(), pub.connect(), sub.connect()]);

      this.client = client;
      this.publisher = pub;
      this.subscriber = sub;
      this.isConnected = true;

      sub.on('message', (channel: string, message: string) => {
        const listeners = this.handlers.get(channel);
        if (listeners) {
          for (const fn of listeners) fn(channel, message);
        }
      });

      console.log(`[Redis] Connected to ${env.REDIS_URL} (instance=${env.INSTANCE_ID})`);
    } catch (err) {
      console.warn('[Redis] Unavailable; falling back to local in-memory Pub/Sub & cache.', (err as Error).message);
      this.client = null;
      this.publisher = null;
      this.subscriber = null;
      this.isConnected = false;
    }
  }

  async subscribe(channel: string, handler: PubSubHandler): Promise<void> {
    let set = this.handlers.get(channel);
    if (!set) {
      set = new Set();
      this.handlers.set(channel, set);
      if (this.isConnected && this.subscriber) {
        await this.subscriber.subscribe(channel);
      } else {
        this.localBus.on(channel, (msg: string) => {
          const listeners = this.handlers.get(channel);
          if (listeners) {
            for (const fn of listeners) fn(channel, msg);
          }
        });
      }
    }
    set.add(handler);
  }

  async publish(channel: string, payload: unknown): Promise<void> {
    const serialized = typeof payload === 'string' ? payload : JSON.stringify(payload);
    if (this.isConnected && this.publisher) {
      await this.publisher.publish(channel, serialized);
    } else {
      this.localBus.emit(channel, serialized);
    }
  }

  async getCache(key: string): Promise<string | null> {
    if (!this.isConnected || !this.client) return null;
    try {
      return await this.client.get(key);
    } catch {
      return null;
    }
  }

  async setCache(key: string, value: string, ttlSeconds = 10): Promise<void> {
    if (!this.isConnected || !this.client) return;
    try {
      await this.client.set(key, value, 'EX', ttlSeconds);
    } catch {
      // Ignore transient cache write failure
    }
  }

  async delCache(key: string): Promise<void> {
    if (!this.isConnected || !this.client) return;
    try {
      await this.client.del(key);
    } catch {
      // Ignore
    }
  }

  async shutdown(): Promise<void> {
    await Promise.allSettled([
      this.client?.quit(),
      this.publisher?.quit(),
      this.subscriber?.quit(),
    ]);
    this.isConnected = false;
  }
}

export const redisManager = new RedisManager();
