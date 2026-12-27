import { describe, it, expect } from 'vitest';
import {
  answerMatchQuestion,
  generateBallCommentary,
  moderateChatMessage,
  type GroundedMatchContext,
} from './ai.service.js';

const mockContext: GroundedMatchContext = {
  matchId: 'demo',
  title: 'India vs Australia',
  venue: 'MCG',
  status: 'LIVE',
  statusText: 'IND 55/1 (5.0 ov)',
  format: 'T20',
  totalOvers: 20,
  currentInnings: 1,
  target: null,
  innings: [
    {
      inningsNumber: 1,
      battingTeam: 'India',
      bowlingTeam: 'Australia',
      totalRuns: 55,
      wickets: 1,
      overs: '5.0',
      runRate: 11.0,
      requiredRunRate: null,
      extrasTotal: 3,
      currentStriker: 'Virat Kohli',
      currentNonStriker: 'Suryakumar Yadav',
      currentBowler: 'Adam Zampa',
      isCompleted: false,
    },
  ],
  topBatters: [
    { name: 'Virat Kohli', runs: 32, balls: 18, fours: 4, sixes: 1, strikeRate: 177.8, isOut: false },
  ],
  topBowlers: [
    { name: 'Mitchell Starc', overs: '2.0', runs: 18, wickets: 1, maidens: 0, economy: 9.0 },
  ],
  lastOverBalls: [
    { label: '4.6', batter: 'Virat Kohli', bowler: 'Adam Zampa', runs: 4, extraType: 'NONE', isWicket: false },
  ],
  totalBallsRecorded: 30,
};

describe('AI service safety & grounding', () => {
  it('blocks abusive and spam messages via moderation', async () => {
    const abusive = await moderateChatMessage('You are such an idiot asshole');
    expect(abusive.allowed).toBe(false);
    expect(abusive.reason).toBeTruthy();

    const spam = await moderateChatMessage('aaaaaaaaaaaaaaaaaaa');
    expect(spam.allowed).toBe(false);

    const normal = await moderateChatMessage('What a cracking cover drive by Kohli!');
    expect(normal.allowed).toBe(true);
  });

  it('answers Ask the Match strictly from DB stats without hallucination', async () => {
    const topRes = await answerMatchQuestion('Who is the top scorer?', mockContext);
    expect(topRes.answer.startsWith('Thank you')).toBe(true);
    expect(topRes.answer).toContain('Virat Kohli');
    expect(topRes.answer).toContain('32');

    const rrRes = await answerMatchQuestion('What is the current run rate?', mockContext);
    expect(rrRes.answer.startsWith('Thank you')).toBe(true);
    expect(rrRes.answer).toContain('11');

    const bowlRes = await answerMatchQuestion('Who took the most wickets?', mockContext);
    expect(bowlRes.answer.startsWith('Thank you')).toBe(true);
    expect(bowlRes.answer).toContain('Mitchell Starc');
    expect(bowlRes.answer).toContain('1 wicket');
  });

  it('explicitly reports unavailable data when no balls exist', async () => {
    const emptyCtx: GroundedMatchContext = { ...mockContext, totalBallsRecorded: 0, topBatters: [], topBowlers: [], lastOverBalls: [] };
    const res = await answerMatchQuestion('Who is the top scorer?', emptyCtx);
    expect(res.answer.startsWith('Thank you')).toBe(true);
    expect(res.answer.toLowerCase()).toMatch(/no match stats have been recorded|unavailable/);
  });

  it('generates grounded fallback commentary when AI keys are absent', async () => {
    const res = await generateBallCommentary({
      over: 1,
      ballInOver: 2,
      batterName: 'Rohit Sharma',
      bowlerName: 'Pat Cummins',
      runsOffBat: 4,
      extraRuns: 0,
      totalRuns: 4,
      extraType: 'NONE',
      isWicket: false,
      wicketType: null,
    });
    expect(res.text).toContain('1.2');
    expect(res.text).toContain('Rohit Sharma');
    expect(res.text).toContain('Pat Cummins');
  });
});
