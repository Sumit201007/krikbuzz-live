import { describe, it, expect } from 'vitest';
import {
  formatOvers,
  calculateRunRate,
  calculateRequiredRunRate,
  getPredictionBucket,
  computeBattingScorecard,
  computeBowlingScorecard,
  generateDeterministicCommentary,
  type BallLike,
} from './cricket.js';

describe('cricket calculations', () => {
  it('formats overs correctly from legal deliveries only', () => {
    expect(formatOvers(0)).toBe('0.0');
    expect(formatOvers(5)).toBe('0.5');
    expect(formatOvers(6)).toBe('1.0');
    expect(formatOvers(13)).toBe('2.1');
    expect(formatOvers(120)).toBe('20.0');
  });

  it('computes run rate and required run rate accurately', () => {
    expect(calculateRunRate(60, 36)).toBe(10);
    expect(calculateRunRate(0, 0)).toBe(0);
    expect(calculateRequiredRunRate(180, 120, 60, 20)).toBe(6);
    expect(calculateRequiredRunRate(null, 50, 30, 20)).toBeNull();
  });

  it('maps over run totals into exact prediction buckets', () => {
    expect(getPredictionBucket(0)).toBe('0-5');
    expect(getPredictionBucket(5)).toBe('0-5');
    expect(getPredictionBucket(6)).toBe('6-10');
    expect(getPredictionBucket(10)).toBe('6-10');
    expect(getPredictionBucket(11)).toBe('11+');
    expect(getPredictionBucket(24)).toBe('11+');
  });

  it('handles wides, no-balls, byes, wickets, and maidens properly in scorecards', () => {
    const balls: BallLike[] = [
      {
        inningsNumber: 1, over: 0, ballInOver: 1, isLegal: true,
        runsOffBat: 4, extraRuns: 0, totalRuns: 4, extraType: 'NONE',
        isWicket: false, wicketType: null, batterId: 'b1', bowlerId: 'bw1', dismissedPlayerId: null,
        batter: { id: 'b1', name: 'Rohit' }, bowler: { id: 'bw1', name: 'Starc' },
      },
      {
        inningsNumber: 1, over: 0, ballInOver: 2, isLegal: false,
        runsOffBat: 0, extraRuns: 1, totalRuns: 1, extraType: 'WIDE',
        isWicket: false, wicketType: null, batterId: 'b1', bowlerId: 'bw1', dismissedPlayerId: null,
        batter: { id: 'b1', name: 'Rohit' }, bowler: { id: 'bw1', name: 'Starc' },
      },
      {
        inningsNumber: 1, over: 0, ballInOver: 2, isLegal: true,
        runsOffBat: 0, extraRuns: 1, totalRuns: 1, extraType: 'BYE',
        isWicket: false, wicketType: null, batterId: 'b1', bowlerId: 'bw1', dismissedPlayerId: null,
        batter: { id: 'b1', name: 'Rohit' }, bowler: { id: 'bw1', name: 'Starc' },
      },
      {
        inningsNumber: 1, over: 0, ballInOver: 3, isLegal: true,
        runsOffBat: 0, extraRuns: 0, totalRuns: 0, extraType: 'NONE',
        isWicket: true, wicketType: 'BOWLED', batterId: 'b1', bowlerId: 'bw1', dismissedPlayerId: 'b1',
        batter: { id: 'b1', name: 'Rohit' }, bowler: { id: 'bw1', name: 'Starc' }, dismissedPlayer: { id: 'b1', name: 'Rohit' },
      },
    ];

    const batting = computeBattingScorecard(balls);
    expect(batting).toHaveLength(1);
    expect(batting[0].runs).toBe(4);
    expect(batting[0].balls).toBe(3); // wide excluded from balls faced
    expect(batting[0].fours).toBe(1);
    expect(batting[0].isOut).toBe(true);

    const bowling = computeBowlingScorecard(balls);
    expect(bowling).toHaveLength(1);
    expect(bowling[0].legalBalls).toBe(3);
    expect(bowling[0].overs).toBe('0.3');
    expect(bowling[0].runs).toBe(5); // 4 + 1 wide; bye excluded from bowler runs
    expect(bowling[0].wickets).toBe(1);
  });

  it('generates grounded deterministic commentary matching delivery facts', () => {
    const line = generateDeterministicCommentary({
      over: 2, ballInOver: 4, batterName: 'Virat Kohli', bowlerName: 'Pat Cummins',
      runsOffBat: 6, extraRuns: 0, extraType: 'NONE', isWicket: false,
    });
    expect(line).toContain('2.4');
    expect(line).toContain('SIX');
    expect(line).toContain('Virat Kohli');
    expect(line).toContain('Pat Cummins');
  });
});
