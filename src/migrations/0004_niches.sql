-- Niches group topics; a topic is what a video is made from.
-- Videos keep a nullable pointer so provenance survives editing.
CREATE TABLE niches (
  id INTEGER PRIMARY KEY,
  name TEXT NOT NULL UNIQUE,
  description TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE niche_topics (
  id INTEGER PRIMARY KEY,
  niche_id INTEGER REFERENCES niches(id) ON DELETE SET NULL,
  topic TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'inbox' CHECK (status IN ('inbox','planned','used','dropped')),
  source TEXT NOT NULL DEFAULT 'manual' CHECK (source IN ('manual','ai')),
  classifier TEXT,
  confidence REAL,
  reason TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX niche_topics_niche ON niche_topics(niche_id, status);

ALTER TABLE videos ADD COLUMN niche_id INTEGER REFERENCES niches(id) ON DELETE SET NULL;
ALTER TABLE videos ADD COLUMN topic_id INTEGER REFERENCES niche_topics(id) ON DELETE SET NULL;
CREATE INDEX videos_niche ON videos(niche_id);
