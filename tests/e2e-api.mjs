import assert from 'node:assert/strict';

const BASE = process.env.API_URL || 'http://localhost:4000';

async function req(path, opts = {}) {
  const res = await fetch(`${BASE}${path}`, {
    ...opts,
    headers: { 'Content-Type': 'application/json', ...(opts.headers || {}) },
  });
  const body = await res.json().catch(() => ({}));
  return { status: res.status, body };
}

async function run() {
  console.log(`Running Krikbuzz Live API E2E checks against ${BASE}...`);

  // 1. Health
  const health = await req('/api/health');
  assert.equal(health.status, 200);
  assert.equal(health.body.status, 'ok');
  console.log('✓ GET /api/health');

  // 2. Auth: signup + login + invalid login
  const email = `test_${Date.now()}@krikbuzz.live`;
  const signup = await req('/api/auth/signup', {
    method: 'POST',
    body: JSON.stringify({ email, password: 'Password123', name: 'Test Fan' }),
  });
  assert.equal(signup.status, 201);
  assert.ok(signup.body.token);
  const fanToken = signup.body.token;
  console.log('✓ POST /api/auth/signup');

  const badLogin = await req('/api/auth/login', {
    method: 'POST',
    body: JSON.stringify({ email, password: 'WrongPassword' }),
  });
  assert.equal(badLogin.status, 401);
  console.log('✓ Invalid credentials rejected (401)');

  const adminLogin = await req('/api/auth/login', {
    method: 'POST',
    body: JSON.stringify({ email: 'admin@krikbuzz.live', password: 'Admin@123' }),
  });
  assert.equal(adminLogin.status, 200);
  const adminToken = adminLogin.body.token;
  console.log('✓ Admin login succeeded');

  // 3. RBAC: FAN cannot call admin simulator endpoint
  const fanSim = await req('/api/matches/demo/simulate', {
    method: 'POST',
    headers: { Authorization: `Bearer ${fanToken}` },
    body: JSON.stringify({ action: 'tick' }),
  });
  assert.equal(fanSim.status, 403);
  console.log('✓ FAN blocked from ADMIN simulator API (403)');

  // 4. Matches & Balls
  const matches = await req('/api/matches');
  assert.equal(matches.status, 200);
  assert.ok(matches.body.matches.some((m) => m.id === 'demo'));

  const balls = await req('/api/matches/demo/balls?since=0');
  assert.equal(balls.status, 200);
  assert.ok(Array.isArray(balls.body.balls));
  for (let i = 1; i < balls.body.balls.length; i++) {
    assert.ok(balls.body.balls[i].seq > balls.body.balls[i - 1].seq);
  }
  console.log(`✓ Demo match & ${balls.body.balls.length} ordered balls verified`);

  // 5. Prediction (future over) + duplicate rejection
  const pred = await req('/api/matches/demo/predictions', {
    method: 'POST',
    headers: { Authorization: `Bearer ${fanToken}` },
    body: JSON.stringify({ innings: 1, over: 19, bucket: '6-10' }),
  });
  assert.equal(pred.status, 201);
  const dupPred = await req('/api/matches/demo/predictions', {
    method: 'POST',
    headers: { Authorization: `Bearer ${fanToken}` },
    body: JSON.stringify({ innings: 1, over: 19, bucket: '11+' }),
  });
  assert.equal(dupPred.status, 409);
  console.log('✓ Predictions creation & duplicate lock verified');

  // 6. Leaderboard
  const lb = await req('/api/matches/demo/leaderboard');
  assert.equal(lb.status, 200);
  console.log('✓ GET /api/matches/demo/leaderboard');

  // 7. Chat moderation (422) + valid chat + rate limiting (429)
  const badChat = await req('/api/matches/demo/chat', {
    method: 'POST',
    headers: { Authorization: `Bearer ${fanToken}` },
    body: JSON.stringify({ text: 'you are an idiot asshole' }),
  });
  assert.equal(badChat.status, 422);
  console.log('✓ Abusive chat rejected with HTTP 422');

  let hit429 = false;
  for (let i = 0; i < 6; i++) {
    const r = await req('/api/matches/demo/chat', {
      method: 'POST',
      headers: { Authorization: `Bearer ${fanToken}` },
      body: JSON.stringify({ text: `Great bowling delivery #${i}!` }),
    });
    if (r.status === 429) hit429 = true;
  }
  assert.equal(hit429, true);
  console.log('✓ Chat rate limit (5 msgs / 10s) verified (HTTP 429)');

  // 8. Ask the Match
  const ask = await req('/api/matches/demo/ask', {
    method: 'POST',
    body: JSON.stringify({ question: 'Who is the top scorer?' }),
  });
  assert.equal(ask.status, 200);
  assert.ok(ask.body.answer);
  console.log(`✓ POST /api/matches/demo/ask -> "${ask.body.answer}"`);

  // 9. Admin manual tick
  const tick = await req('/api/matches/demo/simulate', {
    method: 'POST',
    headers: { Authorization: `Bearer ${adminToken}` },
    body: JSON.stringify({ action: 'tick' }),
  });
  assert.equal(tick.status, 200);
  console.log('✓ Admin simulator tick verified');

  console.log('\nALL E2E API CHECKS PASSED!');
}

run().catch((err) => {
  console.error('E2E FAILED:', err);
  process.exit(1);
});
