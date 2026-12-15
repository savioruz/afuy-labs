-- Photos the user gives when creating a video (upload or link). They are stored locally
-- at creation, because image links expire, and are used before any picture the agent finds.
CREATE TABLE video_photos (
  id INTEGER PRIMARY KEY,
  video_id INTEGER NOT NULL REFERENCES videos(id) ON DELETE CASCADE,
  position INTEGER NOT NULL,
  path TEXT NOT NULL,
  caption TEXT,
  source TEXT NOT NULL CHECK (source IN ('upload', 'link')),
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX video_photos_video ON video_photos(video_id, position);
