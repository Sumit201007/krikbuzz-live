import http from 'node:http';
import { createApp } from './app.js';
import { env } from './config/env.js';
import { prisma } from './config/prisma.js';
import { redisManager } from './config/redis.js';
import { wsHub } from './websocket/hub.js';
import { matchSimulator } from './modules/simulator/simulator.service.js';

async function bootstrap() {
  await redisManager.init();

  const app = createApp();
  const server = http.createServer(app);
  wsHub.attach(server);

  server.listen(env.PORT, () => {
    console.log(`[Server] Krikbuzz Live API listening on http://localhost:${env.PORT} (instance=${env.INSTANCE_ID})`);
    console.log(`[Server] WebSocket endpoint ready at ws://localhost:${env.PORT}/ws?matchId=demo&since=0`);
  });

  // Start the autonomous demo match simulator independent of browser clients
  if (env.SIMULATOR_AUTO_START) {
    try {
      const started = await matchSimulator.start(env.DEMO_MATCH_ID, env.SIMULATOR_INTERVAL_MS);
      if (!started) {
        console.warn(`[Simulator] Match "${env.DEMO_MATCH_ID}" not found yet. Run database seed to enable auto-simulation.`);
      }
    } catch (err) {
      console.warn('[Simulator] Could not auto-start demo match (DB may not be migrated yet):', (err as Error).message);
    }
  }

  const shutdown = async (signal: string) => {
    console.log(`[Server] Received ${signal}, shutting down gracefully...`);
    await matchSimulator.shutdown();
    wsHub.shutdown();
    server.close();
    await redisManager.shutdown();
    await prisma.$disconnect();
    process.exit(0);
  };

  process.on('SIGINT', () => void shutdown('SIGINT'));
  process.on('SIGTERM', () => void shutdown('SIGTERM'));
}

bootstrap().catch((err) => {
  console.error('Fatal startup error:', err);
  process.exit(1);
});
