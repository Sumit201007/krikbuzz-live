import { PrismaClient, PlayerRole, MatchFormat, MatchStatus, TossDecision, UserRole, ExtraType, WicketType, TeamCategory } from '@prisma/client';
import bcrypt from 'bcryptjs';

const prisma = new PrismaClient();

interface SeedPlayer {
  name: string;
  role: PlayerRole;
  battingStyle: string;
  bowlingStyle: string;
  isCaptain?: boolean;
  isViceCaptain?: boolean;
  isWicketKeeper?: boolean;
}

interface SeedTeam {
  name: string;
  shortName: string;
  countryCode: string;
  flagEmoji: string;
  primaryColor: string;
  category: TeamCategory;
  players: SeedPlayer[];
}

const p = (
  name: string,
  role: PlayerRole,
  battingStyle = 'Right-hand bat',
  bowlingStyle = 'Right-arm medium',
  flags: { c?: boolean; vc?: boolean; wk?: boolean } = {}
): SeedPlayer => ({
  name,
  role,
  battingStyle,
  bowlingStyle,
  isCaptain: Boolean(flags.c),
  isViceCaptain: Boolean(flags.vc),
  isWicketKeeper: Boolean(flags.wk),
});

const TEAMS: SeedTeam[] = [
  // ==================== 10 INTERNATIONAL TEAMS (ODI & T20I) ====================
  {
    name: 'India', shortName: 'IND', countryCode: 'IN', flagEmoji: '🇮🇳', primaryColor: '#2563EB', category: TeamCategory.INTERNATIONAL,
    players: [
      p('Rohit Sharma', PlayerRole.BATTER, 'Right-hand bat', 'Right-arm offbreak', { c: true }),
      p('Shubman Gill', PlayerRole.BATTER, 'Right-hand bat', 'Right-arm offbreak', { vc: true }),
      p('Virat Kohli', PlayerRole.BATTER, 'Right-hand bat', 'Right-arm medium'),
      p('Suryakumar Yadav', PlayerRole.BATTER, 'Right-hand bat', 'Right-arm medium'),
      p('Rishabh Pant', PlayerRole.WICKET_KEEPER, 'Left-hand bat', 'None', { wk: true }),
      p('Hardik Pandya', PlayerRole.ALL_ROUNDER, 'Right-hand bat', 'Right-arm fast-medium'),
      p('Ravindra Jadeja', PlayerRole.ALL_ROUNDER, 'Left-hand bat', 'Slow left-arm orthodox'),
      p('Axar Patel', PlayerRole.ALL_ROUNDER, 'Left-hand bat', 'Slow left-arm orthodox'),
      p('Kuldeep Yadav', PlayerRole.BOWLER, 'Left-hand bat', 'Left-arm wrist-spin'),
      p('Jasprit Bumrah', PlayerRole.BOWLER, 'Right-hand bat', 'Right-arm fast'),
      p('Arshdeep Singh', PlayerRole.BOWLER, 'Left-hand bat', 'Left-arm medium-fast'),
    ],
  },
  {
    name: 'Australia', shortName: 'AUS', countryCode: 'AU', flagEmoji: '🇦🇺', primaryColor: '#D97706', category: TeamCategory.INTERNATIONAL,
    players: [
      p('Travis Head', PlayerRole.BATTER, 'Left-hand bat', 'Right-arm offbreak'),
      p('David Warner', PlayerRole.BATTER, 'Left-hand bat', 'Legbreak'),
      p('Mitchell Marsh', PlayerRole.ALL_ROUNDER, 'Right-hand bat', 'Right-arm medium', { c: true }),
      p('Steve Smith', PlayerRole.BATTER, 'Right-hand bat', 'Legbreak'),
      p('Glenn Maxwell', PlayerRole.ALL_ROUNDER, 'Right-hand bat', 'Right-arm offbreak'),
      p('Marcus Stoinis', PlayerRole.ALL_ROUNDER, 'Right-hand bat', 'Right-arm medium'),
      p('Josh Inglis', PlayerRole.WICKET_KEEPER, 'Right-hand bat', 'None', { wk: true }),
      p('Pat Cummins', PlayerRole.BOWLER, 'Right-hand bat', 'Right-arm fast', { vc: true }),
      p('Mitchell Starc', PlayerRole.BOWLER, 'Left-hand bat', 'Left-arm fast'),
      p('Adam Zampa', PlayerRole.BOWLER, 'Right-hand bat', 'Legbreak googly'),
      p('Josh Hazlewood', PlayerRole.BOWLER, 'Left-hand bat', 'Right-arm fast-medium'),
    ],
  },
  {
    name: 'England', shortName: 'ENG', countryCode: 'GB', flagEmoji: '🏴', primaryColor: '#DC2626', category: TeamCategory.INTERNATIONAL,
    players: [
      p('Jos Buttler', PlayerRole.WICKET_KEEPER, 'Right-hand bat', 'None', { c: true, wk: true }),
      p('Phil Salt', PlayerRole.BATTER, 'Right-hand bat', 'Right-arm medium'),
      p('Will Jacks', PlayerRole.ALL_ROUNDER, 'Right-hand bat', 'Right-arm offbreak'),
      p('Joe Root', PlayerRole.BATTER, 'Right-hand bat', 'Right-arm offbreak'),
      p('Harry Brook', PlayerRole.BATTER, 'Right-hand bat', 'Right-arm medium', { vc: true }),
      p('Liam Livingstone', PlayerRole.ALL_ROUNDER, 'Right-hand bat', 'Legbreak'),
      p('Moeen Ali', PlayerRole.ALL_ROUNDER, 'Left-hand bat', 'Right-arm offbreak'),
      p('Sam Curran', PlayerRole.ALL_ROUNDER, 'Left-hand bat', 'Left-arm medium-fast'),
      p('Jofra Archer', PlayerRole.BOWLER, 'Right-hand bat', 'Right-arm fast'),
      p('Adil Rashid', PlayerRole.BOWLER, 'Right-hand bat', 'Legbreak'),
      p('Mark Wood', PlayerRole.BOWLER, 'Right-hand bat', 'Right-arm fast'),
    ],
  },
  {
    name: 'South Africa', shortName: 'SA', countryCode: 'ZA', flagEmoji: '🇿🇦', primaryColor: '#16A34A', category: TeamCategory.INTERNATIONAL,
    players: [
      p('Quinton de Kock', PlayerRole.WICKET_KEEPER, 'Left-hand bat', 'None', { wk: true }),
      p('Reeza Hendricks', PlayerRole.BATTER, 'Right-hand bat', 'Right-arm offbreak'),
      p('Aiden Markram', PlayerRole.ALL_ROUNDER, 'Right-hand bat', 'Right-arm offbreak', { c: true }),
      p('Heinrich Klaasen', PlayerRole.BATTER, 'Right-hand bat', 'Right-arm offbreak'),
      p('David Miller', PlayerRole.BATTER, 'Left-hand bat', 'Right-arm offbreak', { vc: true }),
      p('Tristan Stubbs', PlayerRole.BATTER, 'Right-hand bat', 'Right-arm offbreak'),
      p('Marco Jansen', PlayerRole.ALL_ROUNDER, 'Right-hand bat', 'Left-arm fast'),
      p('Keshav Maharaj', PlayerRole.BOWLER, 'Right-hand bat', 'Slow left-arm orthodox'),
      p('Kagiso Rabada', PlayerRole.BOWLER, 'Left-hand bat', 'Right-arm fast'),
      p('Anrich Nortje', PlayerRole.BOWLER, 'Right-hand bat', 'Right-arm fast'),
      p('Tabraiz Shamsi', PlayerRole.BOWLER, 'Right-hand bat', 'Left-arm wrist-spin'),
    ],
  },
  {
    name: 'Pakistan', shortName: 'PAK', countryCode: 'PK', flagEmoji: '🇵🇰', primaryColor: '#15803D', category: TeamCategory.INTERNATIONAL,
    players: [
      p('Fakhar Zaman', PlayerRole.BATTER, 'Left-hand bat', 'Slow left-arm orthodox'),
      p('Saim Ayub', PlayerRole.BATTER, 'Left-hand bat', 'Right-arm offbreak'),
      p('Babar Azam', PlayerRole.BATTER, 'Right-hand bat', 'Right-arm offbreak', { vc: true }),
      p('Mohammad Rizwan', PlayerRole.WICKET_KEEPER, 'Right-hand bat', 'None', { c: true, wk: true }),
      p('Salman Ali Agha', PlayerRole.ALL_ROUNDER, 'Right-hand bat', 'Right-arm offbreak'),
      p('Iftikhar Ahmed', PlayerRole.ALL_ROUNDER, 'Right-hand bat', 'Right-arm offbreak'),
      p('Shadab Khan', PlayerRole.ALL_ROUNDER, 'Right-hand bat', 'Legbreak'),
      p('Imad Wasim', PlayerRole.ALL_ROUNDER, 'Left-hand bat', 'Slow left-arm orthodox'),
      p('Shaheen Shah Afridi', PlayerRole.BOWLER, 'Left-hand bat', 'Left-arm fast'),
      p('Haris Rauf', PlayerRole.BOWLER, 'Right-hand bat', 'Right-arm fast'),
      p('Naseem Shah', PlayerRole.BOWLER, 'Right-hand bat', 'Right-arm fast'),
    ],
  },
  {
    name: 'New Zealand', shortName: 'NZ', countryCode: 'NZ', flagEmoji: '🇳🇿', primaryColor: '#1E293B', category: TeamCategory.INTERNATIONAL,
    players: [
      p('Devon Conway', PlayerRole.WICKET_KEEPER, 'Left-hand bat', 'None', { wk: true }),
      p('Rachin Ravindra', PlayerRole.ALL_ROUNDER, 'Left-hand bat', 'Slow left-arm orthodox'),
      p('Kane Williamson', PlayerRole.BATTER, 'Right-hand bat', 'Right-arm offbreak', { vc: true }),
      p('Daryl Mitchell', PlayerRole.ALL_ROUNDER, 'Right-hand bat', 'Right-arm medium'),
      p('Glenn Phillips', PlayerRole.ALL_ROUNDER, 'Right-hand bat', 'Right-arm offbreak'),
      p('Mark Chapman', PlayerRole.BATTER, 'Left-hand bat', 'Slow left-arm orthodox'),
      p('Mitchell Santner', PlayerRole.ALL_ROUNDER, 'Left-hand bat', 'Slow left-arm orthodox', { c: true }),
      p('Michael Bracewell', PlayerRole.ALL_ROUNDER, 'Left-hand bat', 'Right-arm offbreak'),
      p('Trent Boult', PlayerRole.BOWLER, 'Right-hand bat', 'Left-arm fast-medium'),
      p('Matt Henry', PlayerRole.BOWLER, 'Right-hand bat', 'Right-arm fast-medium'),
      p('Lockie Ferguson', PlayerRole.BOWLER, 'Right-hand bat', 'Right-arm fast'),
    ],
  },
  {
    name: 'Sri Lanka', shortName: 'SL', countryCode: 'LK', flagEmoji: '🇱🇰', primaryColor: '#1D4ED8', category: TeamCategory.INTERNATIONAL,
    players: [
      p('Pathum Nissanka', PlayerRole.BATTER, 'Right-hand bat', 'None'),
      p('Kusal Mendis', PlayerRole.WICKET_KEEPER, 'Right-hand bat', 'Legbreak', { wk: true }),
      p('Charith Asalanka', PlayerRole.BATTER, 'Left-hand bat', 'Right-arm offbreak', { c: true }),
      p('Sadeera Samarawickrama', PlayerRole.BATTER, 'Right-hand bat', 'None'),
      p('Kamindu Mendis', PlayerRole.ALL_ROUNDER, 'Left-hand bat', 'Ambidextrous spin'),
      p('Wanindu Hasaranga', PlayerRole.ALL_ROUNDER, 'Right-hand bat', 'Legbreak', { vc: true }),
      p('Dasun Shanaka', PlayerRole.ALL_ROUNDER, 'Right-hand bat', 'Right-arm medium'),
      p('Dunith Wellalage', PlayerRole.ALL_ROUNDER, 'Left-hand bat', 'Slow left-arm orthodox'),
      p('Maheesh Theekshana', PlayerRole.BOWLER, 'Right-hand bat', 'Right-arm offbreak'),
      p('Matheesha Pathirana', PlayerRole.BOWLER, 'Right-hand bat', 'Right-arm fast'),
      p('Dushmantha Chameera', PlayerRole.BOWLER, 'Right-hand bat', 'Right-arm fast'),
    ],
  },
  {
    name: 'West Indies', shortName: 'WI', countryCode: 'WI', flagEmoji: '🌴', primaryColor: '#7F1D1D', category: TeamCategory.INTERNATIONAL,
    players: [
      p('Brandon King', PlayerRole.BATTER, 'Right-hand bat', 'None'),
      p('Shai Hope', PlayerRole.WICKET_KEEPER, 'Right-hand bat', 'None', { vc: true, wk: true }),
      p('Nicholas Pooran', PlayerRole.WICKET_KEEPER, 'Left-hand bat', 'None'),
      p('Rovman Powell', PlayerRole.BATTER, 'Right-hand bat', 'Right-arm medium-fast', { c: true }),
      p('Shimron Hetmyer', PlayerRole.BATTER, 'Left-hand bat', 'None'),
      p('Sherfane Rutherford', PlayerRole.ALL_ROUNDER, 'Left-hand bat', 'Right-arm medium'),
      p('Andre Russell', PlayerRole.ALL_ROUNDER, 'Right-hand bat', 'Right-arm fast'),
      p('Romario Shepherd', PlayerRole.ALL_ROUNDER, 'Right-hand bat', 'Right-arm fast-medium'),
      p('Akeal Hosein', PlayerRole.BOWLER, 'Left-hand bat', 'Slow left-arm orthodox'),
      p('Gudakesh Motie', PlayerRole.BOWLER, 'Left-hand bat', 'Slow left-arm orthodox'),
      p('Alzarri Joseph', PlayerRole.BOWLER, 'Right-hand bat', 'Right-arm fast'),
    ],
  },
  {
    name: 'Bangladesh', shortName: 'BAN', countryCode: 'BD', flagEmoji: '🇧🇩', primaryColor: '#047857', category: TeamCategory.INTERNATIONAL,
    players: [
      p('Tanzid Hasan', PlayerRole.BATTER, 'Left-hand bat', 'None'),
      p('Litton Das', PlayerRole.WICKET_KEEPER, 'Right-hand bat', 'None', { wk: true }),
      p('Najmul Hossain Shanto', PlayerRole.BATTER, 'Left-hand bat', 'Right-arm offbreak', { c: true }),
      p('Towhid Hridoy', PlayerRole.BATTER, 'Right-hand bat', 'Right-arm offbreak'),
      p('Shakib Al Hasan', PlayerRole.ALL_ROUNDER, 'Left-hand bat', 'Slow left-arm orthodox'),
      p('Mehidy Hasan Miraz', PlayerRole.ALL_ROUNDER, 'Right-hand bat', 'Right-arm offbreak', { vc: true }),
      p('Mahmudullah', PlayerRole.ALL_ROUNDER, 'Right-hand bat', 'Right-arm offbreak'),
      p('Rishad Hossain', PlayerRole.BOWLER, 'Right-hand bat', 'Legbreak'),
      p('Taskin Ahmed', PlayerRole.BOWLER, 'Left-hand bat', 'Right-arm fast'),
      p('Mustafizur Rahman', PlayerRole.BOWLER, 'Left-hand bat', 'Left-arm fast-medium'),
      p('Shoriful Islam', PlayerRole.BOWLER, 'Left-hand bat', 'Left-arm fast-medium'),
    ],
  },
  {
    name: 'Afghanistan', shortName: 'AFG', countryCode: 'AF', flagEmoji: '🇦🇫', primaryColor: '#1E40AF', category: TeamCategory.INTERNATIONAL,
    players: [
      p('Rahmanullah Gurbaz', PlayerRole.WICKET_KEEPER, 'Right-hand bat', 'None', { wk: true }),
      p('Ibrahim Zadran', PlayerRole.BATTER, 'Right-hand bat', 'Right-arm medium', { vc: true }),
      p('Rahmat Shah', PlayerRole.BATTER, 'Right-hand bat', 'Legbreak'),
      p('Hashmatullah Shahidi', PlayerRole.BATTER, 'Left-hand bat', 'Right-arm offbreak'),
      p('Azmatullah Omarzai', PlayerRole.ALL_ROUNDER, 'Right-hand bat', 'Right-arm fast-medium'),
      p('Mohammad Nabi', PlayerRole.ALL_ROUNDER, 'Right-hand bat', 'Right-arm offbreak'),
      p('Gulbadin Naib', PlayerRole.ALL_ROUNDER, 'Right-hand bat', 'Right-arm medium-fast'),
      p('Rashid Khan', PlayerRole.BOWLER, 'Right-hand bat', 'Legbreak googly', { c: true }),
      p('Noor Ahmad', PlayerRole.BOWLER, 'Right-hand bat', 'Left-arm wrist-spin'),
      p('Fazalhaq Farooqi', PlayerRole.BOWLER, 'Right-hand bat', 'Left-arm fast-medium'),
      p('Naveen-ul-Haq', PlayerRole.BOWLER, 'Right-hand bat', 'Right-arm medium-fast'),
    ],
  },

  // ==================== ALL 10 IPL TEAMS ====================
  {
    name: 'Chennai Super Kings', shortName: 'CSK', countryCode: 'IN', flagEmoji: '🦁', primaryColor: '#EAB308', category: TeamCategory.IPL,
    players: [
      p('Ruturaj Gaikwad', PlayerRole.BATTER, 'Right-hand bat', 'Right-arm offbreak', { c: true }),
      p('Devon Conway', PlayerRole.BATTER, 'Left-hand bat', 'None'),
      p('Rachin Ravindra', PlayerRole.ALL_ROUNDER, 'Left-hand bat', 'Slow left-arm orthodox'),
      p('Ajinkya Rahane', PlayerRole.BATTER, 'Right-hand bat', 'Right-arm medium'),
      p('Shivam Dube', PlayerRole.ALL_ROUNDER, 'Left-hand bat', 'Right-arm medium'),
      p('Ravindra Jadeja', PlayerRole.ALL_ROUNDER, 'Left-hand bat', 'Slow left-arm orthodox', { vc: true }),
      p('MS Dhoni', PlayerRole.WICKET_KEEPER, 'Right-hand bat', 'Right-arm medium', { wk: true }),
      p('Sam Curran', PlayerRole.ALL_ROUNDER, 'Left-hand bat', 'Left-arm medium-fast'),
      p('Ravichandran Ashwin', PlayerRole.BOWLER, 'Right-hand bat', 'Right-arm offbreak'),
      p('Matheesha Pathirana', PlayerRole.BOWLER, 'Right-hand bat', 'Right-arm fast'),
      p('Khaleel Ahmed', PlayerRole.BOWLER, 'Right-hand bat', 'Left-arm fast-medium'),
    ],
  },
  {
    name: 'Mumbai Indians', shortName: 'MI', countryCode: 'IN', flagEmoji: '🔵', primaryColor: '#0284C7', category: TeamCategory.IPL,
    players: [
      p('Rohit Sharma', PlayerRole.BATTER, 'Right-hand bat', 'Right-arm offbreak'),
      p('Ryan Rickelton', PlayerRole.WICKET_KEEPER, 'Left-hand bat', 'None', { wk: true }),
      p('Suryakumar Yadav', PlayerRole.BATTER, 'Right-hand bat', 'Right-arm medium', { vc: true }),
      p('Tilak Varma', PlayerRole.BATTER, 'Left-hand bat', 'Right-arm offbreak'),
      p('Hardik Pandya', PlayerRole.ALL_ROUNDER, 'Right-hand bat', 'Right-arm fast-medium', { c: true }),
      p('Naman Dhir', PlayerRole.ALL_ROUNDER, 'Right-hand bat', 'Right-arm offbreak'),
      p('Mitchell Santner', PlayerRole.ALL_ROUNDER, 'Left-hand bat', 'Slow left-arm orthodox'),
      p('Deepak Chahar', PlayerRole.BOWLER, 'Right-hand bat', 'Right-arm medium-fast'),
      p('Trent Boult', PlayerRole.BOWLER, 'Right-hand bat', 'Left-arm fast-medium'),
      p('Jasprit Bumrah', PlayerRole.BOWLER, 'Right-hand bat', 'Right-arm fast'),
      p('Allah Ghazanfar', PlayerRole.BOWLER, 'Right-hand bat', 'Right-arm offbreak'),
    ],
  },
  {
    name: 'Royal Challengers Bengaluru', shortName: 'RCB', countryCode: 'IN', flagEmoji: '🔴', primaryColor: '#B91C1C', category: TeamCategory.IPL,
    players: [
      p('Virat Kohli', PlayerRole.BATTER, 'Right-hand bat', 'Right-arm medium', { vc: true }),
      p('Phil Salt', PlayerRole.WICKET_KEEPER, 'Right-hand bat', 'Right-arm medium'),
      p('Rajat Patidar', PlayerRole.BATTER, 'Right-hand bat', 'Right-arm offbreak', { c: true }),
      p('Devdutt Padikkal', PlayerRole.BATTER, 'Left-hand bat', 'Right-arm offbreak'),
      p('Liam Livingstone', PlayerRole.ALL_ROUNDER, 'Right-hand bat', 'Legbreak'),
      p('Jitesh Sharma', PlayerRole.WICKET_KEEPER, 'Right-hand bat', 'None', { wk: true }),
      p('Tim David', PlayerRole.BATTER, 'Right-hand bat', 'Right-arm offbreak'),
      p('Krunal Pandya', PlayerRole.ALL_ROUNDER, 'Left-hand bat', 'Slow left-arm orthodox'),
      p('Bhuvneshwar Kumar', PlayerRole.BOWLER, 'Right-hand bat', 'Right-arm medium-fast'),
      p('Josh Hazlewood', PlayerRole.BOWLER, 'Left-hand bat', 'Right-arm fast-medium'),
      p('Yash Dayal', PlayerRole.BOWLER, 'Right-hand bat', 'Left-arm medium-fast'),
    ],
  },
  {
    name: 'Kolkata Knight Riders', shortName: 'KKR', countryCode: 'IN', flagEmoji: '🟣', primaryColor: '#6D28D9', category: TeamCategory.IPL,
    players: [
      p('Quinton de Kock', PlayerRole.WICKET_KEEPER, 'Left-hand bat', 'None', { wk: true }),
      p('Sunil Narine', PlayerRole.ALL_ROUNDER, 'Left-hand bat', 'Right-arm offbreak'),
      p('Ajinkya Rahane', PlayerRole.BATTER, 'Right-hand bat', 'Right-arm medium', { c: true }),
      p('Venkatesh Iyer', PlayerRole.ALL_ROUNDER, 'Left-hand bat', 'Right-arm medium', { vc: true }),
      p('Rinku Singh', PlayerRole.BATTER, 'Left-hand bat', 'Right-arm offbreak'),
      p('Andre Russell', PlayerRole.ALL_ROUNDER, 'Right-hand bat', 'Right-arm fast'),
      p('Ramandeep Singh', PlayerRole.ALL_ROUNDER, 'Right-hand bat', 'Right-arm medium'),
      p('Harshit Rana', PlayerRole.BOWLER, 'Right-hand bat', 'Right-arm fast'),
      p('Anrich Nortje', PlayerRole.BOWLER, 'Right-hand bat', 'Right-arm fast'),
      p('Varun Chakravarthy', PlayerRole.BOWLER, 'Right-hand bat', 'Legbreak'),
      p('Vaibhav Arora', PlayerRole.BOWLER, 'Right-hand bat', 'Right-arm medium-fast'),
    ],
  },
  {
    name: 'Sunrisers Hyderabad', shortName: 'SRH', countryCode: 'IN', flagEmoji: '🟠', primaryColor: '#EA580C', category: TeamCategory.IPL,
    players: [
      p('Travis Head', PlayerRole.BATTER, 'Left-hand bat', 'Right-arm offbreak'),
      p('Abhishek Sharma', PlayerRole.ALL_ROUNDER, 'Left-hand bat', 'Slow left-arm orthodox'),
      p('Ishan Kishan', PlayerRole.WICKET_KEEPER, 'Left-hand bat', 'None'),
      p('Nitish Kumar Reddy', PlayerRole.ALL_ROUNDER, 'Right-hand bat', 'Right-arm medium-fast'),
      p('Heinrich Klaasen', PlayerRole.WICKET_KEEPER, 'Right-hand bat', 'Right-arm offbreak', { wk: true, vc: true }),
      p('Abhinav Manohar', PlayerRole.BATTER, 'Right-hand bat', 'Legbreak'),
      p('Pat Cummins', PlayerRole.BOWLER, 'Right-hand bat', 'Right-arm fast', { c: true }),
      p('Harshal Patel', PlayerRole.BOWLER, 'Right-hand bat', 'Right-arm medium-fast'),
      p('Mohammed Shami', PlayerRole.BOWLER, 'Right-hand bat', 'Right-arm fast'),
      p('Rahul Chahar', PlayerRole.BOWLER, 'Right-hand bat', 'Legbreak'),
      p('Adam Zampa', PlayerRole.BOWLER, 'Right-hand bat', 'Legbreak googly'),
    ],
  },
  {
    name: 'Rajasthan Royals', shortName: 'RR', countryCode: 'IN', flagEmoji: '💗', primaryColor: '#DB2777', category: TeamCategory.IPL,
    players: [
      p('Yashasvi Jaiswal', PlayerRole.BATTER, 'Left-hand bat', 'Legbreak', { vc: true }),
      p('Sanju Samson', PlayerRole.WICKET_KEEPER, 'Right-hand bat', 'None', { c: true, wk: true }),
      p('Nitish Rana', PlayerRole.BATTER, 'Left-hand bat', 'Right-arm offbreak'),
      p('Riyan Parag', PlayerRole.ALL_ROUNDER, 'Right-hand bat', 'Legbreak'),
      p('Dhruv Jurel', PlayerRole.WICKET_KEEPER, 'Right-hand bat', 'None'),
      p('Shimron Hetmyer', PlayerRole.BATTER, 'Left-hand bat', 'None'),
      p('Wanindu Hasaranga', PlayerRole.ALL_ROUNDER, 'Right-hand bat', 'Legbreak'),
      p('Jofra Archer', PlayerRole.BOWLER, 'Right-hand bat', 'Right-arm fast'),
      p('Maheesh Theekshana', PlayerRole.BOWLER, 'Right-hand bat', 'Right-arm offbreak'),
      p('Sandeep Sharma', PlayerRole.BOWLER, 'Right-hand bat', 'Right-arm medium'),
      p('Tushar Deshpande', PlayerRole.BOWLER, 'Left-hand bat', 'Right-arm medium-fast'),
    ],
  },
  {
    name: 'Delhi Capitals', shortName: 'DC', countryCode: 'IN', flagEmoji: '🔷', primaryColor: '#1D4ED8', category: TeamCategory.IPL,
    players: [
      p('KL Rahul', PlayerRole.WICKET_KEEPER, 'Right-hand bat', 'None', { wk: true, vc: true }),
      p('Jake Fraser-McGurk', PlayerRole.BATTER, 'Right-hand bat', 'Legbreak'),
      p('Faf du Plessis', PlayerRole.BATTER, 'Right-hand bat', 'Legbreak'),
      p('Abishek Porel', PlayerRole.WICKET_KEEPER, 'Left-hand bat', 'None'),
      p('Tristan Stubbs', PlayerRole.BATTER, 'Right-hand bat', 'Right-arm offbreak'),
      p('Axar Patel', PlayerRole.ALL_ROUNDER, 'Left-hand bat', 'Slow left-arm orthodox', { c: true }),
      p('Ashutosh Sharma', PlayerRole.BATTER, 'Right-hand bat', 'Right-arm medium'),
      p('Mitchell Starc', PlayerRole.BOWLER, 'Left-hand bat', 'Left-arm fast'),
      p('Kuldeep Yadav', PlayerRole.BOWLER, 'Left-hand bat', 'Left-arm wrist-spin'),
      p('T Natarajan', PlayerRole.BOWLER, 'Left-hand bat', 'Left-arm fast-medium'),
      p('Mukesh Kumar', PlayerRole.BOWLER, 'Right-hand bat', 'Right-arm fast-medium'),
    ],
  },
  {
    name: 'Punjab Kings', shortName: 'PBKS', countryCode: 'IN', flagEmoji: '🛡️', primaryColor: '#DC2626', category: TeamCategory.IPL,
    players: [
      p('Prabhsimran Singh', PlayerRole.WICKET_KEEPER, 'Right-hand bat', 'None', { wk: true }),
      p('Shreyas Iyer', PlayerRole.BATTER, 'Right-hand bat', 'Legbreak', { c: true }),
      p('Josh Inglis', PlayerRole.WICKET_KEEPER, 'Right-hand bat', 'None'),
      p('Glenn Maxwell', PlayerRole.ALL_ROUNDER, 'Right-hand bat', 'Right-arm offbreak', { vc: true }),
      p('Marcus Stoinis', PlayerRole.ALL_ROUNDER, 'Right-hand bat', 'Right-arm medium'),
      p('Shashank Singh', PlayerRole.ALL_ROUNDER, 'Right-hand bat', 'Right-arm medium'),
      p('Nehal Wadhera', PlayerRole.BATTER, 'Left-hand bat', 'Legbreak'),
      p('Marco Jansen', PlayerRole.ALL_ROUNDER, 'Right-hand bat', 'Left-arm fast'),
      p('Arshdeep Singh', PlayerRole.BOWLER, 'Left-hand bat', 'Left-arm medium-fast'),
      p('Yuzvendra Chahal', PlayerRole.BOWLER, 'Right-hand bat', 'Legbreak googly'),
      p('Lockie Ferguson', PlayerRole.BOWLER, 'Right-hand bat', 'Right-arm fast'),
    ],
  },
  {
    name: 'Lucknow Super Giants', shortName: 'LSG', countryCode: 'IN', flagEmoji: '⚡', primaryColor: '#0EA5E9', category: TeamCategory.IPL,
    players: [
      p('Mitchell Marsh', PlayerRole.ALL_ROUNDER, 'Right-hand bat', 'Right-arm medium'),
      p('Aiden Markram', PlayerRole.BATTER, 'Right-hand bat', 'Right-arm offbreak'),
      p('Nicholas Pooran', PlayerRole.WICKET_KEEPER, 'Left-hand bat', 'None', { vc: true }),
      p('Rishabh Pant', PlayerRole.WICKET_KEEPER, 'Left-hand bat', 'None', { c: true, wk: true }),
      p('David Miller', PlayerRole.BATTER, 'Left-hand bat', 'Right-arm offbreak'),
      p('Ayush Badoni', PlayerRole.BATTER, 'Right-hand bat', 'Right-arm offbreak'),
      p('Abdul Samad', PlayerRole.ALL_ROUNDER, 'Right-hand bat', 'Legbreak'),
      p('Shahbaz Ahmed', PlayerRole.ALL_ROUNDER, 'Left-hand bat', 'Slow left-arm orthodox'),
      p('Ravi Bishnoi', PlayerRole.BOWLER, 'Right-hand bat', 'Legbreak googly'),
      p('Mayank Yadav', PlayerRole.BOWLER, 'Right-hand bat', 'Right-arm fast'),
      p('Avesh Khan', PlayerRole.BOWLER, 'Right-hand bat', 'Right-arm fast-medium'),
    ],
  },
  {
    name: 'Gujarat Titans', shortName: 'GT', countryCode: 'IN', flagEmoji: '🏆', primaryColor: '#0F172A', category: TeamCategory.IPL,
    players: [
      p('Shubman Gill', PlayerRole.BATTER, 'Right-hand bat', 'Right-arm offbreak', { c: true }),
      p('Jos Buttler', PlayerRole.WICKET_KEEPER, 'Right-hand bat', 'None', { wk: true }),
      p('Sai Sudharsan', PlayerRole.BATTER, 'Left-hand bat', 'Legbreak'),
      p('Glenn Phillips', PlayerRole.ALL_ROUNDER, 'Right-hand bat', 'Right-arm offbreak'),
      p('Rahul Tewatia', PlayerRole.ALL_ROUNDER, 'Left-hand bat', 'Legbreak'),
      p('Shahrukh Khan', PlayerRole.BATTER, 'Right-hand bat', 'Right-arm offbreak'),
      p('Rashid Khan', PlayerRole.BOWLER, 'Right-hand bat', 'Legbreak googly', { vc: true }),
      p('Washington Sundar', PlayerRole.ALL_ROUNDER, 'Left-hand bat', 'Right-arm offbreak'),
      p('Kagiso Rabada', PlayerRole.BOWLER, 'Left-hand bat', 'Right-arm fast'),
      p('Mohammed Siraj', PlayerRole.BOWLER, 'Right-hand bat', 'Right-arm fast'),
      p('Prasidh Krishna', PlayerRole.BOWLER, 'Right-hand bat', 'Right-arm fast'),
    ],
  },
];

async function upsertTeamWithPlayers(teamData: SeedTeam) {
  const team = await prisma.team.upsert({
    where: { shortName: teamData.shortName },
    update: {
      name: teamData.name,
      countryCode: teamData.countryCode,
      flagEmoji: teamData.flagEmoji,
      primaryColor: teamData.primaryColor,
      category: teamData.category,
    },
    create: {
      name: teamData.name,
      shortName: teamData.shortName,
      countryCode: teamData.countryCode,
      flagEmoji: teamData.flagEmoji,
      primaryColor: teamData.primaryColor,
      category: teamData.category,
    },
  });

  const existingPlayers = await prisma.player.findMany({ where: { teamId: team.id } });
  const players = [];
  for (const pl of teamData.players) {
    const found = existingPlayers.find((ep) => ep.name === pl.name);
    if (found) {
      const updated = await prisma.player.update({
        where: { id: found.id },
        data: {
          role: pl.role,
          battingStyle: pl.battingStyle,
          bowlingStyle: pl.bowlingStyle,
          isCaptain: Boolean(pl.isCaptain),
          isViceCaptain: Boolean(pl.isViceCaptain),
          isWicketKeeper: Boolean(pl.isWicketKeeper),
        },
      });
      players.push(updated);
    } else {
      const created = await prisma.player.create({
        data: {
          name: pl.name,
          teamId: team.id,
          role: pl.role,
          battingStyle: pl.battingStyle,
          bowlingStyle: pl.bowlingStyle,
          isCaptain: Boolean(pl.isCaptain),
          isViceCaptain: Boolean(pl.isViceCaptain),
          isWicketKeeper: Boolean(pl.isWicketKeeper),
        },
      });
      players.push(created);
    }
  }
  return { team, players };
}

async function attachSquads(matchId: string, a: Awaited<ReturnType<typeof upsertTeamWithPlayers>>, b: Awaited<ReturnType<typeof upsertTeamWithPlayers>>) {
  const existing = await prisma.matchPlayer.findMany({ where: { matchId } });
  if (existing.length > 0) {
    // Backfill isViceCaptain flag cleanly
    for (const pl of [...a.players, ...b.players]) {
      await prisma.matchPlayer.updateMany({
        where: { matchId, playerId: pl.id },
        data: {
          isCaptain: pl.isCaptain,
          isViceCaptain: pl.isViceCaptain,
          isWicketKeeper: pl.isWicketKeeper,
        },
      });
    }
    return;
  }

  await prisma.matchPlayer.createMany({
    data: [
      ...a.players.map((pl, idx) => ({
        matchId,
        teamId: a.team.id,
        playerId: pl.id,
        isCaptain: pl.isCaptain,
        isViceCaptain: pl.isViceCaptain,
        isWicketKeeper: pl.isWicketKeeper,
        battingOrder: idx + 1,
      })),
      ...b.players.map((pl, idx) => ({
        matchId,
        teamId: b.team.id,
        playerId: pl.id,
        isCaptain: pl.isCaptain,
        isViceCaptain: pl.isViceCaptain,
        isWicketKeeper: pl.isWicketKeeper,
        battingOrder: idx + 1,
      })),
    ],
    skipDuplicates: true,
  });
}

async function main() {
  console.log('Seeding Krikbuzz Live database (10 IPL + 10 ODI/T20I teams)...');

  const adminPass = await bcrypt.hash('Admin@123', 10);
  const fanPass = await bcrypt.hash('Fan@123', 10);

  const admin = await prisma.user.upsert({
    where: { email: 'admin@krikbuzz.live' },
    update: {},
    create: {
      email: 'admin@krikbuzz.live',
      name: 'Krikbuzz Admin',
      passwordHash: adminPass,
      role: UserRole.ADMIN,
    },
  });

  const fanUsersData = [
    { email: 'arjun@krikbuzz.live', name: 'Sumit Mehta', points: 90, correct: 9, total: 12 },
    { email: 'priya@krikbuzz.live', name: 'Priya Sharma', points: 70, correct: 7, total: 10 },
    { email: 'rohan@krikbuzz.live', name: 'Rohan Verma', points: 60, correct: 6, total: 9 },
    { email: 'maya@krikbuzz.live', name: 'Maya Iyer', points: 40, correct: 4, total: 8 },
    { email: 'fan@krikbuzz.live', name: 'Demo Fan', points: 20, correct: 2, total: 5 },
  ];

  const fanUsers = [];
  for (const fu of fanUsersData) {
    const user = await prisma.user.upsert({
      where: { email: fu.email },
      update: {},
      create: { email: fu.email, name: fu.name, passwordHash: fanPass, role: UserRole.FAN },
    });
    fanUsers.push({ user, ...fu });
  }

  const teamMap: Record<string, Awaited<ReturnType<typeof upsertTeamWithPlayers>>> = {};
  for (const td of TEAMS) {
    teamMap[td.shortName] = await upsertTeamWithPlayers(td);
  }

  // Ensure primary demo match exists (exact ID: "demo")
  const ind = teamMap['IND'];
  const aus = teamMap['AUS'];
  const existingDemo = await prisma.match.findUnique({ where: { id: 'demo' } });
  if (!existingDemo) {
    const demoMatch = await prisma.match.create({
      data: {
        id: 'demo',
        title: 'India vs Australia - Live Demo T20',
        series: 'Krikbuzz AI Champions Trophy (Simulated)',
        venue: 'Melbourne Cricket Ground (MCG)',
        format: MatchFormat.T20,
        category: TeamCategory.INTERNATIONAL,
        status: MatchStatus.LIVE,
        totalOvers: 20,
        isSimulated: true,
        simulatorRunning: true,
        teamAId: ind.team.id,
        teamBId: aus.team.id,
        tossWinnerId: ind.team.id,
        tossDecision: TossDecision.BAT,
        currentInnings: 1,
        statusText: 'India elected to bat first • Simulated live match',
        startTime: new Date(),
      },
    });
    await attachSquads(demoMatch.id, ind, aus);

    const innings1 = await prisma.innings.create({
      data: {
        matchId: demoMatch.id,
        inningsNumber: 1,
        battingTeamId: ind.team.id,
        bowlingTeamId: aus.team.id,
        strikerId: ind.players[0].id,
        nonStrikerId: ind.players[1].id,
        currentBowlerId: aus.players[8].id,
      },
    });

    const opening = [
      { runsOffBat: 4, extraRuns: 0, extraType: ExtraType.NONE, isLegal: true, isWicket: false, commentary: '0.1: FOUR! Crisp cover drive by Rohit Sharma.' },
      { runsOffBat: 0, extraRuns: 0, extraType: ExtraType.NONE, isLegal: true, isWicket: false, commentary: '0.2: Dot ball. Good length outside off.' },
      { runsOffBat: 6, extraRuns: 0, extraType: ExtraType.NONE, isLegal: true, isWicket: false, commentary: '0.3: SIX! Pulled over deep square leg!' },
      { runsOffBat: 1, extraRuns: 0, extraType: ExtraType.NONE, isLegal: true, isWicket: false, commentary: '0.4: Single tucked into the leg side.' },
      { runsOffBat: 0, extraRuns: 1, extraType: ExtraType.WIDE, isLegal: false, isWicket: false, commentary: '0.5: Wide ball down leg side.' },
      { runsOffBat: 2, extraRuns: 0, extraType: ExtraType.NONE, isLegal: true, isWicket: false, commentary: '0.5: Two runs driven through extra cover.' },
      { runsOffBat: 0, extraRuns: 0, extraType: ExtraType.NONE, isLegal: true, isWicket: true, wicketType: WicketType.CAUGHT, commentary: '0.6: WICKET! Caught behind!' },
    ];
    let legal = 0, total = 0, wkts = 0, wds = 0, seq = 1;
    let sId = ind.players[0].id, nsId = ind.players[1].id, nextIdx = 2;
    for (const d of opening) {
      total += d.runsOffBat + d.extraRuns;
      if (d.extraType === ExtraType.WIDE) wds += d.extraRuns;
      await prisma.ball.create({
        data: {
          matchId: demoMatch.id, inningsId: innings1.id, seq, inningsNumber: 1, over: 0,
          ballInOver: Math.min(legal + 1, 6), isLegal: d.isLegal, runsOffBat: d.runsOffBat,
          extraRuns: d.extraRuns, totalRuns: d.runsOffBat + d.extraRuns, extraType: d.extraType,
          isWicket: d.isWicket, wicketType: d.wicketType ?? null, batterId: sId,
          bowlerId: aus.players[8].id, dismissedPlayerId: d.isWicket ? sId : null, commentary: d.commentary,
        },
      });
      if (d.isWicket) { wkts += 1; sId = ind.players[nextIdx++].id; }
      else if (d.runsOffBat % 2 === 1) { [sId, nsId] = [nsId, sId]; }
      if (d.isLegal) legal += 1;
      seq += 1;
    }
    [sId, nsId] = [nsId, sId];
    await prisma.innings.update({
      where: { id: innings1.id },
      data: { totalRuns: total, wickets: wkts, legalBalls: legal, extrasTotal: wds, wides: wds, strikerId: sId, nonStrikerId: nsId, currentBowlerId: aus.players[10].id },
    });
  } else {
    await attachSquads('demo', ind, aus);
  }

  // Rich fixture list covering IPL, ODI, and T20I matches
  const fixtures: Array<{
    id: string;
    title: string;
    series: string;
    venue: string;
    format: MatchFormat;
    category: TeamCategory;
    status: MatchStatus;
    totalOvers: number;
    a: string;
    b: string;
    hoursOffset: number;
    statusText: string;
    winner?: string;
    target?: number;
  }> = [
    // IPL Matches (all 10 teams featured!)
    { id: 'ipl-csk-mi', title: 'CSK vs MI - El Clasico IPL', series: 'IPL 2026', venue: 'M. A. Chidambaram Stadium, Chennai', format: MatchFormat.T20, category: TeamCategory.IPL, status: MatchStatus.UPCOMING, totalOvers: 20, a: 'CSK', b: 'MI', hoursOffset: 4, statusText: 'IPL Match 1 • Scheduled' },
    { id: 'ipl-rcb-kkr', title: 'RCB vs KKR - IPL Thriller', series: 'IPL 2026', venue: 'M. Chinnaswamy Stadium, Bengaluru', format: MatchFormat.T20, category: TeamCategory.IPL, status: MatchStatus.UPCOMING, totalOvers: 20, a: 'RCB', b: 'KKR', hoursOffset: 24, statusText: 'IPL Match 2 • Scheduled' },
    { id: 'ipl-srh-rr', title: 'SRH vs RR - High Voltage IPL', series: 'IPL 2026', venue: 'Rajiv Gandhi Stadium, Hyderabad', format: MatchFormat.T20, category: TeamCategory.IPL, status: MatchStatus.UPCOMING, totalOvers: 20, a: 'SRH', b: 'RR', hoursOffset: 48, statusText: 'IPL Match 3 • Scheduled' },
    { id: 'ipl-dc-gt', title: 'DC vs GT - IPL Clash', series: 'IPL 2026', venue: 'Arun Jaitley Stadium, Delhi', format: MatchFormat.T20, category: TeamCategory.IPL, status: MatchStatus.UPCOMING, totalOvers: 20, a: 'DC', b: 'GT', hoursOffset: 72, statusText: 'IPL Match 4 • Scheduled' },
    { id: 'ipl-pbks-lsg', title: 'PBKS vs LSG - IPL Night Match', series: 'IPL 2026', venue: 'Maharaja Yadavindra Stadium, Mullanpur', format: MatchFormat.T20, category: TeamCategory.IPL, status: MatchStatus.UPCOMING, totalOvers: 20, a: 'PBKS', b: 'LSG', hoursOffset: 96, statusText: 'IPL Match 5 • Scheduled' },

    // ODI Matches
    { id: 'odi-ind-pak', title: 'India vs Pakistan - 1st ODI', series: 'Champions ODI Series', venue: 'Dubai International Stadium', format: MatchFormat.ODI, category: TeamCategory.INTERNATIONAL, status: MatchStatus.UPCOMING, totalOvers: 50, a: 'IND', b: 'PAK', hoursOffset: 30, statusText: 'ODI • 50 overs per side' },
    { id: 'odi-aus-eng', title: 'Australia vs England - 2nd ODI', series: 'Ashes White-Ball Series', venue: 'Sydney Cricket Ground, Sydney', format: MatchFormat.ODI, category: TeamCategory.INTERNATIONAL, status: MatchStatus.UPCOMING, totalOvers: 50, a: 'AUS', b: 'ENG', hoursOffset: 54, statusText: 'ODI • 50 overs per side' },
    { id: 'odi-nz-sa', title: 'New Zealand vs South Africa - 1st ODI', series: 'Southern ODI Cup', venue: 'Eden Park, Auckland', format: MatchFormat.ODI, category: TeamCategory.INTERNATIONAL, status: MatchStatus.UPCOMING, totalOvers: 50, a: 'NZ', b: 'SA', hoursOffset: 80, statusText: 'ODI • 50 overs per side' },
    { id: 'odi-sl-wi', title: 'Sri Lanka vs West Indies - 1st ODI', series: 'Island ODI Challenge', venue: 'R. Premadasa Stadium, Colombo', format: MatchFormat.ODI, category: TeamCategory.INTERNATIONAL, status: MatchStatus.UPCOMING, totalOvers: 50, a: 'SL', b: 'WI', hoursOffset: 102, statusText: 'ODI • 50 overs per side' },
    { id: 'odi-ban-afg', title: 'Bangladesh vs Afghanistan - 1st ODI', series: 'Asian ODI Series', venue: 'Sher-e-Bangla Stadium, Dhaka', format: MatchFormat.ODI, category: TeamCategory.INTERNATIONAL, status: MatchStatus.UPCOMING, totalOvers: 50, a: 'BAN', b: 'AFG', hoursOffset: 120, statusText: 'ODI • 50 overs per side' },

    // T20I Matches
    { id: 'eng-sa-live', title: 'England vs South Africa - 2nd T20I', series: 'Atlantic Bilateral Series (Simulated)', venue: 'Lord’s Cricket Ground, London', format: MatchFormat.T20, category: TeamCategory.INTERNATIONAL, status: MatchStatus.LIVE, totalOvers: 20, a: 'ENG', b: 'SA', hoursOffset: -1, statusText: 'ENG 92/2 (10.0 ov) • Paused simulation' },
    { id: 'ind-eng-upcoming', title: 'India vs England - 1st T20I', series: 'Champions T20I Series 2026', venue: 'Wankhede Stadium, Mumbai', format: MatchFormat.T20, category: TeamCategory.INTERNATIONAL, status: MatchStatus.UPCOMING, totalOvers: 20, a: 'IND', b: 'ENG', hoursOffset: 48, statusText: 'Scheduled • Toss 30 min prior' },
    { id: 'aus-sa-upcoming', title: 'Australia vs South Africa - 3rd T20I', series: 'Southern Hemisphere Cup', venue: 'Sydney Cricket Ground, Sydney', format: MatchFormat.T20, category: TeamCategory.INTERNATIONAL, status: MatchStatus.UPCOMING, totalOvers: 20, a: 'AUS', b: 'SA', hoursOffset: 96, statusText: 'Scheduled • Toss 30 min prior' },
    { id: 't20-pak-nz', title: 'Pakistan vs New Zealand - 1st T20I', series: 'Tri-Nation T20I Series', venue: 'Gaddafi Stadium, Lahore', format: MatchFormat.T20, category: TeamCategory.INTERNATIONAL, status: MatchStatus.UPCOMING, totalOvers: 20, a: 'PAK', b: 'NZ', hoursOffset: 60, statusText: 'Scheduled • Toss 30 min prior' },
    { id: 't20-wi-sl', title: 'West Indies vs Sri Lanka - 2nd T20I', series: 'Caribbean T20I Tour', venue: 'Kensington Oval, Barbados', format: MatchFormat.T20, category: TeamCategory.INTERNATIONAL, status: MatchStatus.UPCOMING, totalOvers: 20, a: 'WI', b: 'SL', hoursOffset: 84, statusText: 'Scheduled • Toss 30 min prior' },
    { id: 't20-afg-ban', title: 'Afghanistan vs Bangladesh - 1st T20I', series: 'Asian T20I Series', venue: 'Sharjah Cricket Stadium', format: MatchFormat.T20, category: TeamCategory.INTERNATIONAL, status: MatchStatus.UPCOMING, totalOvers: 20, a: 'AFG', b: 'BAN', hoursOffset: 110, statusText: 'Scheduled • Toss 30 min prior' },
    { id: 'ind-sa-final', title: 'India vs South Africa - Classic Final', series: 'Krikbuzz World Trophy (Simulated)', venue: 'Kensington Oval, Barbados', format: MatchFormat.T20, category: TeamCategory.INTERNATIONAL, status: MatchStatus.COMPLETED, totalOvers: 20, a: 'IND', b: 'SA', hoursOffset: -48, statusText: 'India won by 7 runs', winner: 'IND', target: 177 },
  ];

  for (const f of fixtures) {
    const tA = teamMap[f.a];
    const tB = teamMap[f.b];
    const startTime = new Date(Date.now() + f.hoursOffset * 3600 * 1000);
    await prisma.match.upsert({
      where: { id: f.id },
      update: {
        category: f.category,
        format: f.format,
        totalOvers: f.totalOvers,
      },
      create: {
        id: f.id,
        title: f.title,
        series: f.series,
        venue: f.venue,
        format: f.format,
        category: f.category,
        status: f.status,
        totalOvers: f.totalOvers,
        isSimulated: true,
        teamAId: tA.team.id,
        teamBId: tB.team.id,
        winnerTeamId: f.winner ? teamMap[f.winner].team.id : null,
        target: f.target ?? null,
        statusText: f.statusText,
        startTime,
        endedAt: f.status === MatchStatus.COMPLETED ? new Date(startTime.getTime() + 3.5 * 3600 * 1000) : null,
      },
    });
    await attachSquads(f.id, tA, tB);
  }

  // Ensure leaderboard seeds exist
  for (const fu of fanUsers) {
    for (const scopeKey of ['GLOBAL', 'demo']) {
      for (const period of ['OVERALL', 'WEEKLY', 'DAILY'] as const) {
        const multiplier = period === 'OVERALL' ? 1 : period === 'WEEKLY' ? 0.7 : 0.4;
        const pts = Math.round((fu.points * multiplier) / 10) * 10;
        const cor = pts / 10;
        const tot = Math.max(cor, Math.round(fu.total * multiplier));
        await prisma.leaderboard.upsert({
          where: { userId_scopeKey_period: { userId: fu.user.id, scopeKey, period } },
          update: {},
          create: {
            userId: fu.user.id, scopeKey, period, totalPoints: pts,
            correctPredictions: cor, totalPredictions: tot,
            accuracy: tot > 0 ? Number(((cor / tot) * 100).toFixed(1)) : 0,
          },
        });
      }
    }
  }

  // Ensure news exists
  if ((await prisma.newsArticle.count()) === 0) {
    await prisma.newsArticle.createMany({
      data: [
        { title: 'IPL 2026: All 10 Squads, Captains & Vice-Captains Live', summary: 'Browse every IPL franchise along with complete ODI and T20I international squads with role tags.', category: 'IPL', author: 'Krikbuzz Desk' },
        { title: 'AI Analytics: Powerplay Tempo Shaping Modern T20 Finishes', summary: 'Teams scoring 52+ in the powerplay convert close chases at a much higher rate.', category: 'AI Insight', author: 'Krikbuzz Analytics Lab' },
        { title: 'Match Break Rules: 3-Min Innings & 10-Min Post-Match Breaks', summary: 'Live demo fixtures now enforce realistic 3-minute innings breaks and 10-minute breaks between matches with live countdowns.', category: 'Platform', author: 'Krikbuzz Engineering' },
        { title: 'Friendly Ask the Match Assistant Upgrade', summary: 'Chat with your cricket buddy AI for instant grounded match stats without noisy live commentary dumps.', category: 'AI Upgrade', author: 'Krikbuzz Editorial' },
      ],
    });
  }

  await prisma.auditLog.create({
    data: { userId: admin.id, action: 'SEED_DATABASE', entity: 'System', metadataJson: JSON.stringify({ teams: TEAMS.length, fixtures: fixtures.length }) },
  });

  console.log(`Seed complete! ${TEAMS.length} teams (10 IPL + 10 International) with 11 players each, ${fixtures.length + 1} matches ready.`);
}

main()
  .catch((e) => {
    console.error('Seed failed:', e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
