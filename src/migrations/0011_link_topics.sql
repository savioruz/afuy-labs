-- Topics drafted from a video link keep where they came from, plus the draft brief and
-- duration the classifier produced. Every SerpAPI call is recorded for the monthly budget.
ALTER TABLE niche_topics ADD COLUMN source_url TEXT;
ALTER TABLE niche_topics ADD COLUMN brief TEXT;
ALTER TABLE niche_topics ADD COLUMN duration_s INTEGER;

CREATE TABLE serpapi_calls (
  id INTEGER PRIMARY KEY,
  started_at TEXT NOT NULL DEFAULT (datetime('now')),
  purpose TEXT NOT NULL,
  query TEXT,
  credits INTEGER NOT NULL DEFAULT 0,
  ok INTEGER NOT NULL DEFAULT 1,
  note TEXT
);
CREATE INDEX serpapi_calls_started ON serpapi_calls(started_at);
