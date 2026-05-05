import Database from 'better-sqlite3';
import path from 'path';
import fs from 'fs';

const DATA_DIR = path.join(process.cwd(), 'data');
const DB_PATH = path.join(DATA_DIR, 'rally.db');

let _db: Database.Database | null = null;

export function getDb(): Database.Database {
  if (_db) return _db;

  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }

  _db = new Database(DB_PATH);
  _db.pragma('journal_mode = WAL');
  _db.pragma('foreign_keys = ON');

  initSchema(_db);
  return _db;
}

function initSchema(db: Database.Database) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS seasons (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      start_date TEXT,
      active INTEGER DEFAULT 1,
      created_at TEXT DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS players (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      active INTEGER DEFAULT 1,
      is_sub INTEGER DEFAULT 0,
      season_id INTEGER,
      created_at TEXT DEFAULT (datetime('now')),
      FOREIGN KEY (season_id) REFERENCES seasons(id)
    );

    CREATE TABLE IF NOT EXISTS sessions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      season_id INTEGER NOT NULL,
      date TEXT NOT NULL,
      status TEXT DEFAULT 'pending',
      num_courts INTEGER DEFAULT 4,
      num_rounds INTEGER DEFAULT 4,
      is_historical INTEGER DEFAULT 0,
      created_at TEXT DEFAULT (datetime('now')),
      FOREIGN KEY (season_id) REFERENCES seasons(id)
    );

    CREATE TABLE IF NOT EXISTS attendance (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      session_id INTEGER NOT NULL,
      player_id INTEGER NOT NULL,
      present INTEGER DEFAULT 1,
      sit_out_count INTEGER DEFAULT 0,
      UNIQUE(session_id, player_id),
      FOREIGN KEY (session_id) REFERENCES sessions(id),
      FOREIGN KEY (player_id) REFERENCES players(id)
    );

    CREATE TABLE IF NOT EXISTS matches (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      session_id INTEGER NOT NULL,
      round INTEGER NOT NULL,
      court INTEGER NOT NULL,
      team_a_p1 INTEGER NOT NULL,
      team_a_p2 INTEGER NOT NULL,
      team_b_p1 INTEGER NOT NULL,
      team_b_p2 INTEGER NOT NULL,
      score_a INTEGER,
      score_b INTEGER,
      status TEXT DEFAULT 'pending',
      created_at TEXT DEFAULT (datetime('now')),
      FOREIGN KEY (session_id) REFERENCES sessions(id)
    );

    CREATE TABLE IF NOT EXISTS sit_outs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      session_id INTEGER NOT NULL,
      round INTEGER NOT NULL,
      player_id INTEGER NOT NULL,
      FOREIGN KEY (session_id) REFERENCES sessions(id),
      FOREIGN KEY (player_id) REFERENCES players(id)
    );

    -- Substitutions: sub_player plays in roster_player's spot for one session
    CREATE TABLE IF NOT EXISTS session_substitutions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      session_id INTEGER NOT NULL,
      roster_player_id INTEGER NOT NULL,
      sub_player_id INTEGER NOT NULL,
      UNIQUE(session_id, roster_player_id),
      FOREIGN KEY (session_id) REFERENCES sessions(id),
      FOREIGN KEY (roster_player_id) REFERENCES players(id),
      FOREIGN KEY (sub_player_id) REFERENCES players(id)
    );

    -- For imported historical session scores (seed data)
    CREATE TABLE IF NOT EXISTS historical_scores (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      player_id INTEGER NOT NULL,
      session_id INTEGER NOT NULL,
      points INTEGER NOT NULL DEFAULT 0,
      UNIQUE(player_id, session_id),
      FOREIGN KEY (player_id) REFERENCES players(id),
      FOREIGN KEY (session_id) REFERENCES sessions(id)
    );
  `);
}
