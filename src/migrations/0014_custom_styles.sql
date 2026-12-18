ALTER TABLE styles ADD COLUMN origin TEXT NOT NULL DEFAULT 'bundled' CHECK (origin IN ('bundled', 'custom'));
ALTER TABLE styles ADD COLUMN source_style_id INTEGER REFERENCES styles(id);
ALTER TABLE styles ADD COLUMN example_key TEXT;
CREATE UNIQUE INDEX styles_example_key ON styles(example_key) WHERE example_key IS NOT NULL;
