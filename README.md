# Rally Leaderboard

Pickleball league management app with automated matchmaking and a real-time leaderboard.

## Quick Start

```bash
# 1. Install dependencies
npm install --legacy-peer-deps

# 2. Seed the database (34 players, 5 weeks of historical data)
npm run seed

# 3. Start the dev server
npm run dev
```

Then open:
- **Leaderboard** (public): http://localhost:3000/leaderboard
- **Organizer login**: http://localhost:3000/organizer

Default organizer password: `rally2024`

---

## Configuration

Edit `.env.local` to change the password and session secret:

```
ORGANIZER_PASSWORD=your-password-here
SESSION_SECRET=some-random-string
```

The SQLite database lives at `data/rally.db` and is created automatically on first run.

---

## Running a Session (Organizer Flow)

1. **Login** at `/organizer` with the organizer password
2. **Dashboard** → click **New Session**, set the date and number of courts/rounds
3. **Check-in** tab: tap each player who's present today (green = present)
4. Click **Generate Round 1** — matchups are automatically created based on leaderboard ranking and partner/opponent history
5. Share per-court QR links (click the QR icon on each match card) OR enter scores centrally from the organizer view
6. After all scores are entered, click **Generate Round 2** — repeat for rounds 3 and 4
7. Click **Close Session** when done

---

## Scoring Rules

- Each player earns the points their team scored (9-3 win → winners get 9, losers get 3)
- Max 36 points per session (4 games × 9 max)
- **Superscoring**: if a player plays a 5th game, only their best 4 game scores count
- Season total = sum of all session scores

---

## Matchmaking Algorithm

The algorithm runs each time you click "Generate Round N":

### 1. Sit-out selection (when N players > 4 × courts)
- Players who have sat out the **fewest** times this session sit out first (to equalize)
- Tie-break: lower-ranked players sit out before higher-ranked

### 2. Top/bottom split
- Present players are ranked by their **season total** (real-time leaderboard rank)
- The top half plays on courts 1–2; the bottom half plays on courts 3–4
- This keeps competition balanced — strong players face each other, newer players face each other

### 3. Partner assignment (greedy, within each half)
- For each half (e.g., 8 players → 2 courts), partners are assigned to minimize:
  - **Partner repeats** (−20 per prior pairing) — heavily penalized
  - **Rank gap** between partners (slight preference for similar ranks)

### 4. Court matchup
- Pairs are matched against each other, minimizing **opponent repeats** (−5 per prior matchup)

### History
- Partner and opponent history is tracked across the **entire season**, not just the current session
- This means the algorithm naturally diversifies matchups week over week

---

## Data Model

| Table | Purpose |
|---|---|
| `seasons` | Season metadata (name, start date) |
| `players` | All players; `is_sub=1` for subs |
| `sessions` | Each weekly play day |
| `attendance` | Who showed up to each session |
| `matches` | Individual 2v2 match records with scores |
| `sit_outs` | Who sat out each round |
| `historical_scores` | Imported seed data for weeks 1–5 |

---

## Per-Court Score Entry

Each match card has a QR icon (🔲). Click it to get a URL like:

```
/organizer/session/[id]/court/[court]?round=1&matchId=42
```

Players on that court can open this link on any phone — no login required — and submit their score directly. The organizer view refreshes automatically.

---

## Features

- ✅ Public leaderboard at `/leaderboard` (auto-refreshes every 5s)
- ✅ Top half / bottom half visual separation (blue vs purple rows)
- ✅ Superscoring (best 4 of N games per session)
- ✅ Automated matchmaking with partner/opponent history
- ✅ Per-court score entry links (no login needed)
- ✅ Organizer can edit any score after the fact
- ✅ Sub player support (won't appear on season roster unless converted)
- ✅ Configurable courts and rounds per session
- ✅ Sit-out rotation tracking
- ✅ Seeded with 34 players and 5 weeks of real historical data
