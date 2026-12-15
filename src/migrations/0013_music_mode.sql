-- Music shorts: no narration, picture-only MP4, the song is uploaded only for analysis and
-- preview in the studio (it is added from the platform's library when posting).
ALTER TABLE videos ADD COLUMN kind TEXT NOT NULL DEFAULT 'narrated' CHECK (kind IN ('narrated', 'music'));

CREATE TABLE video_songs (
  video_id INTEGER PRIMARY KEY REFERENCES videos(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  artist TEXT NOT NULL,
  file TEXT,
  duration_s REAL NOT NULL,
  song_duration_s REAL,
  bpm REAL,
  sync_beats INTEGER NOT NULL DEFAULT 1,
  mood TEXT,
  topic TEXT,
  source_link TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
