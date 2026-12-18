CREATE TABLE character_versions_v16 (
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
  render_type TEXT NOT NULL CHECK (render_type IN ('code', 'sprite', 'rig')),
  rig TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE(character_id, version_no)
);
INSERT INTO character_versions_v16 (id, character_id, version_no, name, description, visual_rules, expressions, reference_image, palette, component_key, render_type, created_at)
  SELECT id, character_id, version_no, name, description, visual_rules, expressions, reference_image, palette, component_key, render_type, created_at FROM character_versions;
DROP TABLE character_versions;
ALTER TABLE character_versions_v16 RENAME TO character_versions;
CREATE INDEX character_versions_character ON character_versions(character_id, version_no DESC);
