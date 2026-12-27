export interface User {
  id: string;
  email: string;
  name: string;
  role: 'FAN' | 'ADMIN';
  createdAt?: string;
}

export interface Team {
  id: string;
  name: string;
  shortName: string;
  countryCode: string;
  flagEmoji: string;
  primaryColor: string;
  category?: 'IPL' | 'INTERNATIONAL';
}

export interface Player {
  id: string;
  name: string;
  role: 'BATTER' | 'BOWLER' | 'ALL_ROUNDER' | 'WICKET_KEEPER';
  battingStyle: string;
  bowlingStyle: string;
  isCaptain?: boolean;
  isViceCaptain?: boolean;
  isWicketKeeper?: boolean;
  battingOrder?: number;
}

export interface TeamWithPlayers extends Team {
  players: Player[];
}

export interface BallData {
  id: string;
  matchId: string;
  inningsId: string;
  seq: number;
  innings: number;
  inningsNumber: number;
  over: number;
  overNumber: number;
  ballInOver: number;
  label: string;
  isLegal: boolean;
  runsOffBat: number;
  extraRuns: number;
  runs: number;
  totalRuns: number;
  extraType: 'NONE' | 'WIDE' | 'NO_BALL' | 'BYE' | 'LEG_BYE';
  isWicket: boolean;
  wicketType: string | null;
  batterId: string;
  bowlerId: string;
  batter: string;
  bowler: string;
  dismissedPlayer: string | null;
  commentary: string;
  aiCommentary?: string | null;
  timestamp: string;
}

export interface BattingRow {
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

export interface BowlingRow {
  playerId: string;
  name: string;
  legalBalls: number;
  overs: string;
  maidens: number;
  runs: number;
  wickets: number;
  economy: number;
}

export interface InningsDetail {
  id: string;
  inningsNumber: number;
  battingTeam: Team;
  bowlingTeam: Team;
  totalRuns: number;
  wickets: number;
  legalBalls: number;
  overs: string;
  runRate: number;
  requiredRunRate: number | null;
  target: number | null;
  extras: { total: number; wides: number; noBalls: number; byes: number; legByes: number };
  isCompleted: boolean;
  striker: Player | null;
  nonStriker: Player | null;
  currentBowler: Player | null;
  battingScorecard: BattingRow[];
  bowlingScorecard: BowlingRow[];
  overSummary: Array<{ over: number; runs: number; wickets: number; cumulativeRuns: number }>;
  aiSummary: string | null;
  highlights: string[];
  topBatterSummary: string | null;
  topBowlerSummary: string | null;
}

export interface MatchSummary {
  id: string;
  title: string;
  series: string;
  venue: string;
  format: 'T20' | 'ODI' | 'TEST';
  category?: 'IPL' | 'INTERNATIONAL';
  status: 'UPCOMING' | 'LIVE' | 'COMPLETED';
  totalOvers: number;
  isSimulated: boolean;
  simulatorRunning: boolean;
  breakType?: 'NONE' | 'INNINGS_BREAK' | 'MATCH_BREAK';
  nextResumeAt?: string | null;
  currentInnings: number;
  target: number | null;
  statusText: string | null;
  startTime: string;
  teamA: Team;
  teamB: Team;
  winnerTeam: Team | null;
  liveScore: {
    battingTeam: string;
    battingTeamName: string;
    totalRuns: number;
    wickets: number;
    overs: string;
    runRate: number;
    requiredRunRate: number | null;
  } | null;
}

export interface MatchDetail extends Omit<MatchSummary, 'liveScore'> {
  tossWinner: Team | null;
  tossDecision: string | null;
  lastSeq: number;
  playingXI: { teamA: Player[]; teamB: Player[] };
  innings: InningsDetail[];
  activeInnings: InningsDetail | null;
  recentBalls: BallData[];
}

export interface PredictionRecord {
  id: string;
  matchId: string;
  userId: string;
  innings: number;
  over: number;
  bucket: '0-5' | '6-10' | '11+';
  status: 'PENDING' | 'LOCKED' | 'SCORED';
  actualRuns: number | null;
  pointsAwarded: number;
  isCorrect: boolean | null;
  createdAt: string;
}

export interface LeaderboardEntry {
  rank: number;
  userId: string;
  username: string;
  totalPoints: number;
  correctPredictions: number;
  totalPredictions: number;
  accuracy: number;
}

export interface ChatMsg {
  id: string;
  matchId: string;
  userId: string;
  username: string;
  userRole?: string;
  text: string;
  createdAt: string;
}

export interface NewsArticle {
  id: string;
  title: string;
  summary: string;
  category: string;
  author: string;
  publishedAt: string;
}
