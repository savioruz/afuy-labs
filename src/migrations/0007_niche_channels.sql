-- A niche is one channel (a YouTube, TikTok or Instagram account) with its own subject and audience.
ALTER TABLE niches ADD COLUMN handle TEXT;
ALTER TABLE niches ADD COLUMN audience TEXT;

CREATE TABLE niche_platforms (
  niche_id INTEGER NOT NULL REFERENCES niches(id) ON DELETE CASCADE,
  preset_id INTEGER NOT NULL REFERENCES platform_presets(id) ON DELETE CASCADE,
  PRIMARY KEY (niche_id, preset_id)
);
