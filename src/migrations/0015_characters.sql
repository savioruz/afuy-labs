-- Characters are global; versions and their asset references remain available to pinned videos.
CREATE TABLE characters (
  id INTEGER PRIMARY KEY,
  current_version_id INTEGER REFERENCES character_versions(id),
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  deleted_at TEXT
);

CREATE TABLE character_versions (
  id INTEGER PRIMARY KEY,
  character_id INTEGER NOT NULL REFERENCES characters(id),
  version_no INTEGER NOT NULL,
  name TEXT NOT NULL,
  description TEXT NOT NULL,
  visual_rules TEXT NOT NULL,
  expressions TEXT NOT NULL,
  reference_image TEXT,
  palette TEXT NOT NULL DEFAULT '[]',
  component_key TEXT,
  render_type TEXT NOT NULL CHECK (render_type IN ('code', 'sprite')),
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE(character_id, version_no)
);
CREATE INDEX character_versions_character ON character_versions(character_id, version_no DESC);
ALTER TABLE niches ADD COLUMN default_character_id INTEGER REFERENCES characters(id) ON DELETE SET NULL;
ALTER TABLE videos ADD COLUMN character_version_id INTEGER REFERENCES character_versions(id);
CREATE INDEX videos_character_version ON videos(character_version_id);

INSERT INTO characters (id) VALUES (1);
INSERT INTO character_versions (id, character_id, version_no, name, description, visual_rules, expressions, component_key, render_type)
VALUES (1, 1, 1, 'Bang Jo', 'A friendly Indonesian explainer with an expressive face.',
  'Draw a warm, friendly adult Indonesian man as a simple consistent vector character: warm brown skin, short dark hair, round head, dark eyebrows, cream shirt and blue jacket. Keep the same silhouette and palette in every scene. Render with clean outlines and transparent surroundings.',
  '{"idle":"Relaxed smile, eyes open","shocked":"Wide eyes and open mouth","confused":"Raised eyebrow and tilted head","smug":"One eyebrow raised with a knowing smile","explaining":"Friendly smile and one hand raised","talking":"Eyes open and mouth moving"}', 'bang-jo', 'code');
UPDATE characters SET current_version_id = 1 WHERE id = 1;
