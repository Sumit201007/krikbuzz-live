export interface BallLike {
  inningsNumber: number;
  over: number;
  ballInOver: number;
  isLegal: boolean;
  runsOffBat: number;
  extraRuns: number;
  totalRuns: number;
  extraType: 'NONE' | 'WIDE' | 'NO_BALL' | 'BYE' | 'LEG_BYE';
  isWicket: boolean;
  wicketType: string | null;
  batterId: string;
  bowlerId: string;
  dismissedPlayerId: string | null;
  batter?: { id: string; name: string };
  bowler?: { id: string; name: string };
  dismissedPlayer?: { id: string; name: string } | null;
}

export interface BattingStatRow {
  playerId: string;
  name: string;
  runs: number;
  balls: number;
  fours: number;
  sixes: number;
  strikeRate: number;
  isOut: boolean;
  dismissalText: string;
}

export interface BowlingStatRow {
  playerId: string;
  name: string;
  legalBalls: number;
  overs: string;
  maidens: number;
  runs: number;
  wickets: number;
  economy: number;
}

export function formatOvers(legalBalls: number): string {
  const completed = Math.floor(legalBalls / 6);
  const balls = legalBalls % 6;
  return `${completed}.${balls}`;
}

export function calculateRunRate(runs: number, legalBalls: number): number {
  if (legalBalls <= 0) return 0;
  return Number(((runs * 6) / legalBalls).toFixed(2));
}

export function calculateRequiredRunRate(
  target: number | null | undefined,
  currentRuns: number,
  legalBalls: number,
  totalOvers: number
): number | null {
  if (!target) return null;
  const remainingRuns = Math.max(0, target - currentRuns);
  const remainingBalls = Math.max(0, totalOvers * 6 - legalBalls);
  if (remainingBalls <= 0) return remainingRuns > 0 ? 99.99 : 0;
  return Number(((remainingRuns * 6) / remainingBalls).toFixed(2));
}

export function getPredictionBucket(runs: number): '0-5' | '6-10' | '11+' {
  if (runs <= 5) return '0-5';
  if (runs <= 10) return '6-10';
  return '11+';
}

export function computeBattingScorecard(balls: BallLike[]): BattingStatRow[] {
  const map = new Map<string, BattingStatRow>();

  for (const ball of balls) {
    const id = ball.batterId;
    const name = ball.batter?.name ?? 'Batter';
    if (!map.has(id)) {
      map.set(id, {
        playerId: id,
        name,
        runs: 0,
        balls: 0,
        fours: 0,
        sixes: 0,
        strikeRate: 0,
        isOut: false,
        dismissalText: 'not out',
      });
    }
    const row = map.get(id)!;
    // Wides do not count as balls faced by batter
    if (ball.extraType !== 'WIDE') {
      row.balls += 1;
    }
    row.runs += ball.runsOffBat;
    if (ball.runsOffBat === 4) row.fours += 1;
    if (ball.runsOffBat === 6) row.sixes += 1;
    row.strikeRate = row.balls > 0 ? Number(((row.runs / row.balls) * 100).toFixed(1)) : 0;

    if (ball.isWicket) {
      const dismissedId = ball.dismissedPlayerId ?? ball.batterId;
      if (!map.has(dismissedId)) {
        map.set(dismissedId, {
          playerId: dismissedId,
          name: ball.dismissedPlayer?.name ?? name,
          runs: 0,
          balls: 0,
          fours: 0,
          sixes: 0,
          strikeRate: 0,
          isOut: true,
          dismissalText: formatDismissal(ball.wicketType, ball.bowler?.name),
        });
      } else {
        const dRow = map.get(dismissedId)!;
        dRow.isOut = true;
        dRow.dismissalText = formatDismissal(ball.wicketType, ball.bowler?.name);
      }
    }
  }

  return Array.from(map.values());
}

export function computeBowlingScorecard(balls: BallLike[]): BowlingStatRow[] {
  const map = new Map<string, BowlingStatRow & { overRuns: Map<number, { runs: number; legal: number }> }>();

  for (const ball of balls) {
    const id = ball.bowlerId;
    const name = ball.bowler?.name ?? 'Bowler';
    if (!map.has(id)) {
      map.set(id, {
        playerId: id,
        name,
        legalBalls: 0,
        overs: '0.0',
        maidens: 0,
        runs: 0,
        wickets: 0,
        economy: 0,
        overRuns: new Map(),
      });
    }

    const row = map.get(id)!;
    // Byes & leg-byes are not charged against the bowler
    const bowlerRuns =
      ball.extraType === 'BYE' || ball.extraType === 'LEG_BYE'
        ? 0
        : ball.runsOffBat + ball.extraRuns;
    row.runs += bowlerRuns;

    if (ball.isLegal) {
      row.legalBalls += 1;
    }

    // Run-outs are not credited to bowler
    if (ball.isWicket && ball.wicketType !== 'RUN_OUT') {
      row.wickets += 1;
    }

    const oEntry = row.overRuns.get(ball.over) ?? { runs: 0, legal: 0 };
    oEntry.runs += bowlerRuns;
    if (ball.isLegal) oEntry.legal += 1;
    row.overRuns.set(ball.over, oEntry);
  }

  return Array.from(map.values()).map((row) => {
    let maidens = 0;
    for (const o of row.overRuns.values()) {
      if (o.legal >= 6 && o.runs === 0) maidens += 1;
    }
    const overs = formatOvers(row.legalBalls);
    const economy = calculateRunRate(row.runs, row.legalBalls);
    return {
      playerId: row.playerId,
      name: row.name,
      legalBalls: row.legalBalls,
      overs,
      maidens,
      runs: row.runs,
      wickets: row.wickets,
      economy,
    };
  });
}

function formatDismissal(wicketType: string | null, bowlerName?: string): string {
  const b = bowlerName ? ` b ${bowlerName}` : '';
  switch (wicketType) {
    case 'BOWLED':
      return `b ${bowlerName ?? 'bowler'}`;
    case 'CAUGHT':
      return `c field${b}`;
    case 'LBW':
      return `lbw${b}`;
    case 'STUMPED':
      return `st wk${b}`;
    case 'HIT_WICKET':
      return `hit wicket${b}`;
    case 'RUN_OUT':
      return 'run out';
    default:
      return 'out';
  }
}

export function generateDeterministicCommentary(input: {
  over: number;
  ballInOver: number;
  batterName: string;
  bowlerName: string;
  runsOffBat: number;
  extraRuns: number;
  extraType: 'NONE' | 'WIDE' | 'NO_BALL' | 'BYE' | 'LEG_BYE';
  isWicket: boolean;
  wicketType?: string | null;
}): string {
  const label = `${input.over}.${input.ballInOver}`;

  if (input.isWicket) {
    const typeLabel = input.wicketType ? input.wicketType.replace('_', ' ') : 'OUT';
    return `${label}: WICKET! ${typeLabel}! ${input.bowlerName} gets ${input.batterName} walking back to the pavilion.`;
  }

  if (input.extraType === 'WIDE') {
    return `${label}: Wide ball from ${input.bowlerName}. ${input.extraRuns} extra run${input.extraRuns === 1 ? '' : 's'} added.`;
  }

  if (input.extraType === 'NO_BALL') {
    const batMsg = input.runsOffBat > 0 ? ` ${input.batterName} takes ${input.runsOffBat} off the bat as well!` : '';
    return `${label}: NO BALL! Overstepped by ${input.bowlerName}. Free hit coming up.${batMsg}`;
  }

  if (input.extraType === 'BYE') {
    return `${label}: ${input.extraRuns} bye${input.extraRuns === 1 ? '' : 's'} sneaked past the keeper off ${input.bowlerName}.`;
  }

  if (input.extraType === 'LEG_BYE') {
    return `${label}: ${input.extraRuns} leg bye${input.extraRuns === 1 ? '' : 's'} deflected off the pads of ${input.batterName}.`;
  }

  switch (input.runsOffBat) {
    case 0:
      return `${label}: Dot ball. Tight line from ${input.bowlerName}, well played by ${input.batterName}.`;
    case 1:
      return `${label}: Single taken. ${input.batterName} rotates the strike neatly off ${input.bowlerName}.`;
    case 2:
      return `${label}: Two runs! Good running between the wickets by ${input.batterName}.`;
    case 3:
      return `${label}: Three runs! Placed cleanly into the outfield gap by ${input.batterName}.`;
    case 4:
      return `${label}: FOUR! ${input.batterName} finds the boundary crisply off ${input.bowlerName}.`;
    case 6:
      return `${label}: SIX! Massive strike by ${input.batterName} off ${input.bowlerName}!`;
    default:
      return `${label}: ${input.runsOffBat} runs scored by ${input.batterName} off ${input.bowlerName}.`;
  }
}
