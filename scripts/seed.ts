// Run with: npm run seed
import Database from 'better-sqlite3';
import path from 'path';
import fs from 'fs';

const DATA_DIR = path.join(process.cwd(), 'data');
const DB_PATH = path.join(DATA_DIR, 'rally.db');

if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });

const db = new Database(DB_PATH);
db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

// Initialize schema
db.exec(`
  CREATE TABLE IF NOT EXISTS seasons (
    id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL, start_date TEXT,
    active INTEGER DEFAULT 1, created_at TEXT DEFAULT (datetime('now'))
  );
  CREATE TABLE IF NOT EXISTS players (
    id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL, active INTEGER DEFAULT 1,
    is_sub INTEGER DEFAULT 0, season_id INTEGER, created_at TEXT DEFAULT (datetime('now')),
    FOREIGN KEY (season_id) REFERENCES seasons(id)
  );
  CREATE TABLE IF NOT EXISTS sessions (
    id INTEGER PRIMARY KEY AUTOINCREMENT, season_id INTEGER NOT NULL, date TEXT NOT NULL,
    status TEXT DEFAULT 'pending', num_courts INTEGER DEFAULT 4, num_rounds INTEGER DEFAULT 4,
    is_historical INTEGER DEFAULT 0, created_at TEXT DEFAULT (datetime('now')),
    FOREIGN KEY (season_id) REFERENCES seasons(id)
  );
  CREATE TABLE IF NOT EXISTS attendance (
    id INTEGER PRIMARY KEY AUTOINCREMENT, session_id INTEGER NOT NULL, player_id INTEGER NOT NULL,
    present INTEGER DEFAULT 1, sit_out_count INTEGER DEFAULT 0,
    UNIQUE(session_id, player_id),
    FOREIGN KEY (session_id) REFERENCES sessions(id), FOREIGN KEY (player_id) REFERENCES players(id)
  );
  CREATE TABLE IF NOT EXISTS matches (
    id INTEGER PRIMARY KEY AUTOINCREMENT, session_id INTEGER NOT NULL, round INTEGER NOT NULL,
    court INTEGER NOT NULL, team_a_p1 INTEGER NOT NULL, team_a_p2 INTEGER NOT NULL,
    team_b_p1 INTEGER NOT NULL, team_b_p2 INTEGER NOT NULL, score_a INTEGER, score_b INTEGER,
    status TEXT DEFAULT 'pending', created_at TEXT DEFAULT (datetime('now')),
    FOREIGN KEY (session_id) REFERENCES sessions(id)
  );
  CREATE TABLE IF NOT EXISTS sit_outs (
    id INTEGER PRIMARY KEY AUTOINCREMENT, session_id INTEGER NOT NULL, round INTEGER NOT NULL,
    player_id INTEGER NOT NULL, FOREIGN KEY (session_id) REFERENCES sessions(id),
    FOREIGN KEY (player_id) REFERENCES players(id)
  );
  CREATE TABLE IF NOT EXISTS historical_scores (
    id INTEGER PRIMARY KEY AUTOINCREMENT, player_id INTEGER NOT NULL, session_id INTEGER NOT NULL,
    points INTEGER NOT NULL DEFAULT 0,
    UNIQUE(player_id, session_id),
    FOREIGN KEY (player_id) REFERENCES players(id), FOREIGN KEY (session_id) REFERENCES sessions(id)
  );
`);

// Seed data — 34 players, 5 weeks of scores from the leaderboard screenshot
const SEASON_NAME = 'Spring 2025';

const playerData = [
  // name, w1, w2, w3, w4, w5
  ['Ally',       36, 36, 32, 34, 34],
  ['Blair',      34, 33, 36, 27, 36],
  ['Lia',        29, 36, 32, 34, 32],
  ['Isabel',     30, 32, 29, 35, 36],
  ['Paige',      31, 30, 36, 32, 31],
  ['Jennifer C', 36, 36, 22, 33, 16],
  ['Suzanne',    36, 21, 29, 28, 29],
  ['Alissa',     18, 24, 34, 34, 31],
  ['Morgan',     29, 31, 14, 31, 32],
  ['Hunter',     30, 26, 27, 24, 29],
  ['Sarah',      31, 20, 21, 32, 30],
  ['Jenn W',     36, 30, 24, 23, 20],
  ['Grace',      21, 23, 35, 24, 29],
  ['Mary',       33, 20, 20, 22, 33],
  ['Isabella',   28, 24, 21, 33, 20],
  ['Murphy',     25, 18, 24, 23, 31],
  ['Christine',  35, 32, 19, 17, 17],
  ['Alicia',     20, 31, 25, 22, 22],
  ['Beatriz',    21, 20, 23, 31, 25],
  ['Caroline',   18, 29, 22, 24, 27],
  ['Erin',       21, 32, 27, 34,  0],
  ['Rachael',    28, 20, 33, 31,  0],
  ['Katia',      29, 16, 34, 32,  0],
  ['Payton',     30, 29, 12, 12, 25],
  ['Haley',      30,  0, 23, 30, 23],
  ['Caz',        22, 14, 35,  6, 25],
  ['Julie',      20, 18, 14, 25, 17],
  ['MacKenzie',  21,  0, 10, 24, 18],
  ['Liz',        10, 13, 13, 16, 14],
  ['Jackie P',   20, 19, 16,  0,  0],
  ['Calysta',     0, 27,  0,  0, 22],
  ['Nicole',      0, 26, 13,  0,  0],
  ['Hedy',       19,  0,  0,  0,  0],
  ['April',       6,  0,  0,  0,  0],
] as const;

const sessionDates = [
  '2025-01-07',
  '2025-01-14',
  '2025-01-21',
  '2025-01-28',
  '2025-02-04',
];

const runSeed = db.transaction(() => {
  // Clear existing data
  db.exec(`
    DELETE FROM historical_scores;
    DELETE FROM sit_outs;
    DELETE FROM matches;
    DELETE FROM attendance;
    DELETE FROM sessions;
    DELETE FROM players;
    DELETE FROM seasons;
  `);

  // Create season
  const seasonResult = db
    .prepare('INSERT INTO seasons (name, start_date, active) VALUES (?, ?, 1)')
    .run(SEASON_NAME, sessionDates[0]);
  const seasonId = seasonResult.lastInsertRowid as number;

  // Create players
  const insertPlayer = db.prepare(
    'INSERT INTO players (name, active, is_sub, season_id) VALUES (?, 1, 0, ?)'
  );
  const playerIds: number[] = [];
  for (const [name] of playerData) {
    const r = insertPlayer.run(name, seasonId);
    playerIds.push(r.lastInsertRowid as number);
  }

  // Create 5 historical sessions
  const insertSession = db.prepare(
    'INSERT INTO sessions (season_id, date, status, is_historical, num_courts, num_rounds) VALUES (?, ?, ?, ?, 4, 4)'
  );
  const insertHistScore = db.prepare(
    'INSERT INTO historical_scores (player_id, session_id, points) VALUES (?, ?, ?)'
  );
  const insertAttendance = db.prepare(
    'INSERT OR IGNORE INTO attendance (session_id, player_id, present) VALUES (?, ?, 1)'
  );

  for (let week = 0; week < 5; week++) {
    const sessionResult = insertSession.run(seasonId, sessionDates[week], 'completed', 1);
    const sessionId = sessionResult.lastInsertRowid as number;

    for (let i = 0; i < playerData.length; i++) {
      const pts = playerData[i][week + 1] as number;
      const playerId = playerIds[i];
      insertHistScore.run(playerId, sessionId, pts);
      if (pts > 0) {
        insertAttendance.run(sessionId, playerId);
      }
    }
  }

  console.log(`Seeded season "${SEASON_NAME}" with ${playerData.length} players and 5 historical sessions.`);
  console.log(`Database: ${DB_PATH}`);
});

runSeed();
db.close();
