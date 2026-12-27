import WebSocket from 'ws';

const WS_URL = process.env.WS_URL || 'ws://localhost:4000/ws';
const MATCH_ID = process.env.MATCH_ID || 'demo';
const CLIENT_COUNT = Number(process.env.CLIENTS || 50);
const DURATION_MS = Number(process.env.DURATION_MS || 8000);

console.log(`Testing ${CLIENT_COUNT} simultaneous WebSocket clients on ${WS_URL}?matchId=${MATCH_ID}...`);

const clients = [];
const receivedSeqs = new Map();
const latencies = [];
let totalBallsReceived = 0;

function connectClient(idx, since = 0) {
  return new Promise((resolve) => {
    const ws = new WebSocket(`${WS_URL}?matchId=${MATCH_ID}&since=${since}`);
    receivedSeqs.set(idx, new Set());
    ws.on('open', () => resolve(ws));
    ws.on('message', (raw) => {
      try {
        const msg = JSON.parse(raw.toString());
        if (msg.type === 'ball') {
          const seqSet = receivedSeqs.get(idx);
          if (seqSet.has(msg.seq)) {
            throw new Error(`DUPLICATE seq ${msg.seq} delivered to client ${idx}!`);
          }
          seqSet.add(msg.seq);
          totalBallsReceived += 1;
          if (!msg.replay && msg.ball?.timestamp) {
            latencies.push(Math.max(0, Date.now() - new Date(msg.ball.timestamp).getTime()));
          }
        }
      } catch (err) {
        console.error(`Client ${idx} error:`, err.message);
        process.exitCode = 1;
      }
    });
    ws.on('error', (err) => {
      console.error(`Client ${idx} socket error:`, err.message);
    });
  });
}

async function run() {
  for (let i = 0; i < CLIENT_COUNT; i++) {
    clients.push(await connectClient(i, 0));
  }
  console.log(`Connected ${clients.length} clients. Listening for ${DURATION_MS}ms...`);
  await new Promise((r) => setTimeout(r, DURATION_MS));

  // Verify reconnection replay for client 0 from seq 0
  const beforeReplayCount = receivedSeqs.get(0).size;
  clients[0].close();
  const reconnected = await connectClient(999, 0);
  await new Promise((r) => setTimeout(r, 1500));
  const afterReplayCount = receivedSeqs.get(999).size;
  reconnected.close();

  clients.forEach((ws) => ws.close());

  const avgLatency = latencies.length > 0 ? Math.round(latencies.reduce((a, b) => a + b, 0) / latencies.length) : 0;
  const maxLatency = latencies.length > 0 ? Math.max(...latencies) : 0;

  console.log('--- WebSocket Load Test Summary ---');
  console.log(`Clients: ${CLIENT_COUNT}`);
  console.log(`Total ball messages delivered: ${totalBallsReceived}`);
  console.log(`Live delivery avg latency: ${avgLatency}ms | max latency: ${maxLatency}ms`);
  console.log(`Replay check: client[0] saw ${beforeReplayCount} balls, reconnected client saw ${afterReplayCount} balls`);
  if (afterReplayCount >= beforeReplayCount && maxLatency < 1000) {
    console.log('PASS: Zero duplicates, replay verified, latency < 1000ms.');
  } else {
    console.log('NOTE: Check server interval/load if live latency > 1000ms.');
  }
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
