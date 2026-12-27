import crypto from 'node:crypto';
import { env } from '../../config/env.js';
import { generateDeterministicCommentary } from '../../utils/cricket.js';

export type AIProviderName = 'gemini' | 'groq' | 'openrouter' | 'bedrock';

interface AIResult {
  text: string;
  provider: string;
  model: string;
  isFallback: boolean;
}

const ABUSIVE_PATTERNS: RegExp[] = [
  /\b(fuck|fucking|fucker|shit|bullshit|asshole|bitch|bastard|dickhead|cunt|slut|whore|motherfucker)\b/i,
  /\b(idiot|stupid\s+idiot|moron|retard|kill\s+yourself|kys|die\s+you|hate\s+you\s+all)\b/i,
  /\b(nigger|faggot|chink|paki|kike|spic)\b/i,
  /\b(scam\s+link|click\s+here\s+free\s+crypto|buy\s+followers|whatsapp\s+number\s+\+?\d{7,})\b/i,
];

function hasConfiguredProvider(p: AIProviderName): boolean {
  switch (p) {
    case 'gemini':
      return Boolean(env.GEMINI_API_KEY);
    case 'groq':
      return Boolean(env.GROQ_API_KEY);
    case 'openrouter':
      return Boolean(env.OPENROUTER_API_KEY);
    case 'bedrock':
      return Boolean(env.AWS_ACCESS_KEY_ID && env.AWS_SECRET_ACCESS_KEY);
  }
}

function getProviderOrder(): AIProviderName[] {
  if (env.AI_PROVIDER === 'none') return [];
  const configuredOrder = env.AI_FALLBACK_ORDER.split(',')
    .map((s) => s.trim().toLowerCase())
    .filter((s): s is AIProviderName =>
      ['gemini', 'groq', 'openrouter', 'bedrock'].includes(s)
    );
  const preferred = env.AI_PROVIDER as AIProviderName;
  const dedup = Array.from(new Set([preferred, ...configuredOrder]));
  return dedup.filter(hasConfiguredProvider);
}

async function callGemini(systemPrompt: string, userPrompt: string): Promise<AIResult> {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${env.GEMINI_MODEL}:generateContent?key=${env.GEMINI_API_KEY}`;
  const resp = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    signal: AbortSignal.timeout(8000),
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: systemPrompt }] },
      contents: [{ role: 'user', parts: [{ text: userPrompt }] }],
      generationConfig: { temperature: 0.3, maxOutputTokens: 280 },
    }),
  });
  if (!resp.ok) throw new Error(`Gemini HTTP ${resp.status}`);
  const data = (await resp.json()) as {
    candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
  };
  const text = data.candidates?.[0]?.content?.parts?.[0]?.text?.trim();
  if (!text) throw new Error('Gemini returned empty response');
  return { text, provider: 'gemini', model: env.GEMINI_MODEL, isFallback: false };
}

async function callOpenAICompatible(
  url: string,
  apiKey: string,
  model: string,
  provider: AIProviderName,
  systemPrompt: string,
  userPrompt: string
): Promise<AIResult> {
  const resp = await fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiKey}`,
    },
    signal: AbortSignal.timeout(8000),
    body: JSON.stringify({
      model,
      messages: [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: userPrompt },
      ],
      temperature: 0.3,
      max_tokens: 280,
    }),
  });
  if (!resp.ok) throw new Error(`${provider} HTTP ${resp.status}`);
  const data = (await resp.json()) as {
    choices?: Array<{ message?: { content?: string } }>;
  };
  const text = data.choices?.[0]?.message?.content?.trim();
  if (!text) throw new Error(`${provider} returned empty response`);
  return { text, provider, model, isFallback: false };
}

function sha256Hex(data: string): string {
  return crypto.createHash('sha256').update(data, 'utf8').digest('hex');
}

function hmac(key: string | Buffer, data: string): Buffer {
  return crypto.createHmac('sha256', key).update(data, 'utf8').digest();
}

async function callBedrock(systemPrompt: string, userPrompt: string): Promise<AIResult> {
  const region = env.AWS_REGION;
  const host = `bedrock-runtime.${region}.amazonaws.com`;
  const modelId = env.BEDROCK_MODEL_ID;
  const path = `/model/${encodeURIComponent(modelId)}/invoke`;
  const body = JSON.stringify({
    anthropic_version: 'bedrock-2023-05-31',
    max_tokens: 280,
    temperature: 0.3,
    system: systemPrompt,
    messages: [{ role: 'user', content: userPrompt }],
  });

  const now = new Date();
  const amzDate = now.toISOString().replace(/[:-]|\.\d{3}/g, '');
  const dateStamp = amzDate.slice(0, 8);
  const service = 'bedrock';
  const payloadHash = sha256Hex(body);
  const canonicalHeaders = `content-type:application/json\nhost:${host}\nx-amz-date:${amzDate}\n`;
  const signedHeaders = 'content-type;host;x-amz-date';
  const canonicalRequest = ['POST', path, '', canonicalHeaders, signedHeaders, payloadHash].join('\n');
  const credentialScope = `${dateStamp}/${region}/${service}/aws4_request`;
  const stringToSign = ['AWS4-HMAC-SHA256', amzDate, credentialScope, sha256Hex(canonicalRequest)].join('\n');
  const kDate = hmac(`AWS4${env.AWS_SECRET_ACCESS_KEY}`, dateStamp);
  const kRegion = hmac(kDate, region);
  const kService = hmac(kRegion, service);
  const kSigning = hmac(kService, 'aws4_request');
  const signature = crypto.createHmac('sha256', kSigning).update(stringToSign, 'utf8').digest('hex');
  const authHeader = `AWS4-HMAC-SHA256 Credential=${env.AWS_ACCESS_KEY_ID}/${credentialScope}, SignedHeaders=${signedHeaders}, Signature=${signature}`;

  const resp = await fetch(`https://${host}${path}`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-Amz-Date': amzDate,
      Authorization: authHeader,
    },
    signal: AbortSignal.timeout(8000),
    body,
  });
  if (!resp.ok) throw new Error(`Bedrock HTTP ${resp.status}`);
  const data = (await resp.json()) as { content?: Array<{ text?: string }> };
  const text = data.content?.[0]?.text?.trim();
  if (!text) throw new Error('Bedrock returned empty response');
  return { text, provider: 'bedrock', model: modelId, isFallback: false };
}

async function generateWithFallback(systemPrompt: string, userPrompt: string): Promise<AIResult | null> {
  const providers = getProviderOrder();
  for (const provider of providers) {
    try {
      if (provider === 'gemini') {
        return await callGemini(systemPrompt, userPrompt);
      }
      if (provider === 'groq') {
        return await callOpenAICompatible(
          'https://api.groq.com/openai/v1/chat/completions',
          env.GROQ_API_KEY!,
          env.GROQ_MODEL,
          'groq',
          systemPrompt,
          userPrompt
        );
      }
      if (provider === 'openrouter') {
        return await callOpenAICompatible(
          'https://openrouter.ai/api/v1/chat/completions',
          env.OPENROUTER_API_KEY!,
          env.OPENROUTER_MODEL,
          'openrouter',
          systemPrompt,
          userPrompt
        );
      }
      if (provider === 'bedrock') {
        return await callBedrock(systemPrompt, userPrompt);
      }
    } catch (err) {
      console.warn(`[AI] Provider "${provider}" failed, trying next fallback:`, (err as Error).message);
    }
  }
  return null;
}

export async function generateBallCommentary(ballData: {
  over: number;
  ballInOver: number;
  batterName: string;
  bowlerName: string;
  runsOffBat: number;
  extraRuns: number;
  totalRuns: number;
  extraType: 'NONE' | 'WIDE' | 'NO_BALL' | 'BYE' | 'LEG_BYE';
  isWicket: boolean;
  wicketType: string | null;
}): Promise<AIResult> {
  const fallbackText = generateDeterministicCommentary(ballData);
  const systemPrompt =
    'You are a concise cricket commentator. Write exactly ONE short, vivid commentary sentence (max 22 words) describing ONLY the provided delivery facts. Never invent extra runs, wickets, players, milestones, or statistics not in the JSON.';
  const userPrompt = `Delivery facts JSON:\n${JSON.stringify(ballData)}`;

  const ai = await generateWithFallback(systemPrompt, userPrompt);
  if (ai) {
    const clean = ai.text.replace(/\s+/g, ' ').replace(/^["']|["']$/g, '').trim();
    return { ...ai, text: `${ballData.over}.${ballData.ballInOver}: ${clean}` };
  }
  return {
    text: fallbackText,
    provider: 'deterministic-template',
    model: 'template-v1',
    isFallback: true,
  };
}

export async function moderateChatMessage(text: string): Promise<{
  allowed: boolean;
  reason?: string;
  provider: string;
}> {
  const trimmed = text.trim();
  if (!trimmed) {
    return { allowed: false, reason: 'Message cannot be empty.', provider: 'rule-filter' };
  }

  // Always check fast deterministic rules first (instant & reliable offline)
  for (const regex of ABUSIVE_PATTERNS) {
    if (regex.test(trimmed)) {
      return {
        allowed: false,
        reason: 'Your message was blocked by moderation for containing abusive, harassing, or spam language. Please keep the fan chat respectful.',
        provider: 'rule-filter',
      };
    }
  }

  // Detect excessive repeated characters/spam
  if (/(.)\1{10,}/.test(trimmed)) {
    return {
      allowed: false,
      reason: 'Your message looks like spam (excessive repeated characters). Please post a normal cricket comment.',
      provider: 'rule-filter',
    };
  }

  const ai = await generateWithFallback(
    'You are a strict sports chat moderator. Reply ONLY with valid JSON: {"allowed": true} or {"allowed": false, "reason": "short helpful explanation"}. Block abuse, slurs, harassment, threats, explicit hate, or spam. Allow normal cricket banter and excitement.',
    `Message to moderate: ${JSON.stringify(trimmed)}`
  );

  if (ai) {
    try {
      const jsonMatch = ai.text.match(/\{[\s\S]*\}/);
      if (jsonMatch) {
        const parsed = JSON.parse(jsonMatch[0]) as { allowed?: boolean; reason?: string };
        if (parsed.allowed === false) {
          return {
            allowed: false,
            reason: parsed.reason || 'Message flagged as inappropriate by AI moderation.',
            provider: ai.provider,
          };
        }
        return { allowed: true, provider: ai.provider };
      }
    } catch {
      // Fall through to allow if AI JSON was malformed (already passed rule filter)
    }
  }

  return { allowed: true, provider: 'rule-filter' };
}

export interface GroundedMatchContext {
  matchId: string;
  title: string;
  venue: string;
  status: string;
  statusText: string | null;
  format: string;
  totalOvers: number;
  currentInnings: number;
  target: number | null;
  innings: Array<{
    inningsNumber: number;
    battingTeam: string;
    bowlingTeam: string;
    totalRuns: number;
    wickets: number;
    overs: string;
    runRate: number;
    requiredRunRate: number | null;
    extrasTotal: number;
    currentStriker: string | null;
    currentNonStriker: string | null;
    currentBowler: string | null;
    isCompleted: boolean;
  }>;
  topBatters: Array<{ name: string; runs: number; balls: number; fours: number; sixes: number; strikeRate: number; isOut: boolean }>;
  topBowlers: Array<{ name: string; overs: string; runs: number; wickets: number; maidens: number; economy: number }>;
  lastOverBalls: Array<{ label: string; batter: string; bowler: string; runs: number; extraType: string; isWicket: boolean }>;
  totalBallsRecorded: number;
}

function ensureFriendlyThankYou(text: string): string {
  const trimmed = text.trim();
  if (/^thank\s+you/i.test(trimmed)) return trimmed;
  return `Thank you my friend! ${trimmed}`;
}

export async function answerMatchQuestion(
  question: string,
  context: GroundedMatchContext
): Promise<{ answer: string; provider: string; model: string; isFallback: boolean }> {
  const systemPrompt =
    'You are "Ask the Match", a warm, friendly cricket buddy AI assistant. ALWAYS begin every single reply with "Thank you" (like "Thank you my friend!" or "Thank you for asking, buddy!") and talk in a cheerful, supportive friend-like tone. NEVER include live ball-by-ball commentary lines or play-by-play narration—only clear, friendly stat answers. Use ONLY the supplied verified match JSON; NEVER invent player stats, scores, wickets, overs, or outcomes. If data is unavailable, warmly say thank you and explain that the data is not available yet.';
  const userPrompt = `Verified Match Stats JSON (no live commentary):\n${JSON.stringify(context)}\n\nFriend's Question: ${question}`;

  const ai = await generateWithFallback(systemPrompt, userPrompt);
  if (ai) {
    return {
      answer: ensureFriendlyThankYou(ai.text),
      provider: ai.provider,
      model: ai.model,
      isFallback: ai.isFallback,
    };
  }

  // Deterministic strictly-grounded friendly answer engine (no live commentary!)
  const q = question.toLowerCase();
  const activeInnings =
    context.innings.find((i) => i.inningsNumber === context.currentInnings) ??
    context.innings[context.innings.length - 1];

  let answer: string;

  if (!activeInnings || context.totalBallsRecorded === 0) {
    answer = `Thank you for asking, buddy! Right now no match stats have been recorded yet for ${context.title} (${context.statusText ?? context.status}). Check back once play gets underway and I'll happily share everything with you!`;
  } else if (q.includes('top scorer') || q.includes('most runs') || q.includes('highest score') || q.includes('leading batter')) {
    const top = context.topBatters[0];
    answer = top
      ? `Thank you for asking, friend! The top scorer right now is ${top.name} with ${top.runs} runs off ${top.balls} balls (${top.fours} fours, ${top.sixes} sixes, strike rate ${top.strikeRate}). Pretty solid batting, right?`
      : 'Thank you my friend! Top scorer stats aren’t available just yet, ask me again in a moment!';
  } else if (q.includes('most wickets') || q.includes('top bowler') || q.includes('best bowler') || q.includes('leading wicket')) {
    const top = context.topBowlers[0];
    answer = top
      ? `Thank you for checking in, buddy! ${top.name} is leading the bowling attack with ${top.wickets} wicket${top.wickets === 1 ? '' : 's'} for ${top.runs} runs in ${top.overs} overs (economy ${top.economy}). Love seeing that spell!`
      : 'Thank you my friend! Bowling stats aren’t available just yet.';
  } else if (q.includes('required run rate') || q.includes('rrr') || q.includes('runs required') || q.includes('need to win') || q.includes('target')) {
    if (context.target) {
      const need = Math.max(0, context.target - activeInnings.totalRuns);
      answer = `Thank you for asking, friend! The target is ${context.target}, and ${activeInnings.battingTeam} need ${need} more run${need === 1 ? '' : 's'} at a required run rate of ${activeInnings.requiredRunRate ?? 'N/A'}. Going to be a fun finish!`;
    } else {
      answer = `Thank you buddy! We're still in the 1st innings so there's no target set yet — ${activeInnings.battingTeam} are currently ${activeInnings.totalRuns}/${activeInnings.wickets} in ${activeInnings.overs} overs.`;
    }
  } else if (q.includes('run rate') || q.includes('crr')) {
    answer = `Thank you my friend! ${activeInnings.battingTeam}'s current run rate is ${activeInnings.runRate}, sitting at ${activeInnings.totalRuns}/${activeInnings.wickets} after ${activeInnings.overs} overs.`;
  } else if (q.includes('last over') || q.includes('recent') || q.includes('previous over')) {
    if (context.lastOverBalls.length === 0) {
      answer = 'Thank you buddy! Recent over numbers aren’t ready just yet.';
    } else {
      const runsSum = context.lastOverBalls.reduce((sum, b) => sum + b.runs, 0);
      const wktSum = context.lastOverBalls.filter((b) => b.isWicket).length;
      answer = `Thank you for asking, friend! Instead of spamming you with live commentary, here’s the quick summary of the last ${context.lastOverBalls.length} deliveries: ${runsSum} run${runsSum === 1 ? '' : 's'} scored and ${wktSum} wicket${wktSum === 1 ? '' : 's'} taken.`;
    }
  } else if (q.includes('currently batting') || q.includes('at the crease') || q.includes('striker') || q.includes('who is batting')) {
    const parts = [activeInnings.currentStriker, activeInnings.currentNonStriker].filter(Boolean);
    answer = parts.length > 0
      ? `Thank you buddy! Out in the middle right now we have ${activeInnings.currentStriker ?? 'N/A'} (striker) and ${activeInnings.currentNonStriker ?? 'N/A'} (non-striker), facing ${activeInnings.currentBowler ?? 'N/A'}.`
      : 'Thank you my friend! Crease details aren’t available right now.';
  } else if (q.includes('bowler') || q.includes('who is bowling')) {
    answer = activeInnings.currentBowler
      ? `Thank you for asking, friend! ${activeInnings.currentBowler} is bowling right now.`
      : 'Thank you buddy! Current bowler info isn’t available yet.';
  } else if (q.includes('extras') || q.includes('wide') || q.includes('no ball')) {
    answer = `Thank you my friend! So far ${activeInnings.battingTeam} have picked up ${activeInnings.extrasTotal} extras in innings ${activeInnings.inningsNumber}.`;
  } else if (q.includes('venue') || q.includes('where') || q.includes('stadium')) {
    answer = `Thank you buddy! ${context.title} is happening at ${context.venue}. What a great ground for cricket!`;
  } else if (q.includes('hi') || q.includes('hello') || q.includes('hey') || q.includes('kaise ho') || q.includes('friend')) {
    answer = `Thank you for saying hi, my friend! I'm doing great and enjoying ${context.title}. Right now ${activeInnings.battingTeam} are ${activeInnings.totalRuns}/${activeInnings.wickets} (${activeInnings.overs} ov). Ask me anything about top scorers, wickets, run rate, or teams!`;
  } else {
    const topBat = context.topBatters[0];
    const topBowl = context.topBowlers[0];
    answer = `Thank you for asking, friend! Here’s a quick friendly update on ${context.title}: ${activeInnings.battingTeam} are ${activeInnings.totalRuns}/${activeInnings.wickets} in ${activeInnings.overs} overs (CRR: ${activeInnings.runRate}${context.target ? `, Target: ${context.target}, RRR: ${activeInnings.requiredRunRate}` : ''}).${topBat ? ` Best batter so far is ${topBat.name} (${topBat.runs} off ${topBat.balls}).` : ''}${topBowl ? ` Best bowler is ${topBowl.name} (${topBowl.wickets}/${topBowl.runs} in ${topBowl.overs}).` : ''} Always here if you want more stats!`;
  }

  return {
    answer,
    provider: 'friendly-grounded-buddy',
    model: 'buddy-v2',
    isFallback: true,
  };
}

export async function generateInningsSummary(data: {
  matchTitle: string;
  inningsNumber: number;
  battingTeam: string;
  bowlingTeam: string;
  totalRuns: number;
  wickets: number;
  overs: string;
  extrasTotal: number;
  topBatter: { name: string; runs: number; balls: number; fours: number; sixes: number } | null;
  topBowler: { name: string; wickets: number; runs: number; overs: string } | null;
  wicketsCount: number;
  foursCount: number;
  sixesCount: number;
}): Promise<{
  summary: string;
  highlights: string[];
  topBatterSummary: string;
  topBowlerSummary: string;
  provider: string;
}> {
  const topBatterSummary = data.topBatter
    ? `${data.topBatter.name}: ${data.topBatter.runs} (${data.topBatter.balls} balls, ${data.topBatter.fours}×4, ${data.topBatter.sixes}×6)`
    : 'No batting data recorded';
  const topBowlerSummary = data.topBowler
    ? `${data.topBowler.name}: ${data.topBowler.wickets}/${data.topBowler.runs} (${data.topBowler.overs} overs)`
    : 'No bowling data recorded';
  const fallbackHighlights = [
    `${data.battingTeam} posted ${data.totalRuns}/${data.wickets} in ${data.overs} overs with ${data.extrasTotal} extras.`,
    `Boundary count: ${data.foursCount} fours and ${data.sixesCount} sixes struck during the innings.`,
    data.topBowler
      ? `${data.topBowler.name} led the ${data.bowlingTeam} attack with ${data.topBowler.wickets} wicket${data.topBowler.wickets === 1 ? '' : 's'}.`
      : `${data.bowlingTeam} took ${data.wicketsCount} wickets across the innings.`,
  ];
  const fallbackSummary = `${data.battingTeam} finished innings ${data.inningsNumber} at ${data.totalRuns}/${data.wickets} (${data.overs} overs) against ${data.bowlingTeam}.`;

  const ai = await generateWithFallback(
    'Return ONLY valid JSON: {"summary":"one concise sentence","highlights":["h1","h2","h3"]}. Use ONLY the provided facts; never invent stats.',
    `Innings stats JSON:\n${JSON.stringify(data)}`
  );

  if (ai) {
    try {
      const m = ai.text.match(/\{[\s\S]*\}/);
      if (m) {
        const parsed = JSON.parse(m[0]) as { summary?: string; highlights?: string[] };
        if (parsed.summary && Array.isArray(parsed.highlights) && parsed.highlights.length >= 3) {
          return {
            summary: parsed.summary,
            highlights: parsed.highlights.slice(0, 3),
            topBatterSummary,
            topBowlerSummary,
            provider: ai.provider,
          };
        }
      }
    } catch {
      // Fallback below
    }
  }

  return {
    summary: fallbackSummary,
    highlights: fallbackHighlights,
    topBatterSummary,
    topBowlerSummary,
    provider: 'deterministic-template',
  };
}

export function getAIStatus() {
  const configured = (['gemini', 'groq', 'openrouter', 'bedrock'] as AIProviderName[]).filter(
    hasConfiguredProvider
  );
  return {
    primaryProvider: env.AI_PROVIDER,
    configuredProviders: configured,
    fallbackActive: configured.length === 0,
  };
}
