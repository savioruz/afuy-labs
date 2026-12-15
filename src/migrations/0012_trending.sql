-- Daily trending lists (TikTok trends + YouTube Shorts songs), kept forever.
-- One row per trend item per day; a re-fetch of the same query/channel on the same day replaces its rows.
CREATE TABLE trends (
  id INTEGER PRIMARY KEY,
  run_date TEXT NOT NULL,
  platform TEXT NOT NULL CHECK (platform IN ('tiktok', 'youtube')),
  kind TEXT NOT NULL CHECK (kind IN ('song', 'hashtag', 'video')),
  title TEXT NOT NULL,
  author TEXT,
  link TEXT,
  duration_s INTEGER,
  rank INTEGER,
  plays INTEGER,
  region TEXT,
  query TEXT NOT NULL,
  channel_id INTEGER REFERENCES niches(id) ON DELETE SET NULL,
  fetched_at TEXT NOT NULL DEFAULT (datetime('now')),
  raw_json TEXT,
  used_at TEXT
);
CREATE INDEX trends_date ON trends(run_date, platform, kind);
CREATE INDEX trends_channel ON trends(channel_id);

CREATE TABLE trend_fetches (
  id INTEGER PRIMARY KEY,
  started_at TEXT NOT NULL DEFAULT (datetime('now')),
  purpose TEXT NOT NULL,
  query TEXT,
  credits INTEGER NOT NULL DEFAULT 0,
  items INTEGER NOT NULL DEFAULT 0,
  ok INTEGER NOT NULL DEFAULT 1,
  note TEXT
);
CREATE INDEX trend_fetches_started ON trend_fetches(started_at);

-- Keyword a channel's daily TikTok trend query uses; empty means the channel is skipped.
ALTER TABLE niches ADD COLUMN trend_keyword TEXT;
