CREATE TABLE providers_v3 (
    id INTEGER PRIMARY KEY,
    kind TEXT NOT NULL CHECK (kind IN ('agent','tts','image_gen','web_search','web_fetch')),
    protocol TEXT NOT NULL DEFAULT 'openai',
    label TEXT NOT NULL,
    base_url TEXT NOT NULL,
    model TEXT NOT NULL,
    voice TEXT,
    price_in REAL NOT NULL DEFAULT 0,
    price_out REAL NOT NULL DEFAULT 0,
    price_unit REAL NOT NULL DEFAULT 0,
    enabled INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );
  INSERT INTO providers_v3 (id, kind, protocol, label, base_url, model, voice, price_in, price_out, price_unit, enabled, created_at)
    SELECT id, kind, protocol, label, base_url, model, voice, price_in, price_out, price_unit, enabled, created_at FROM providers;
  DROP TABLE providers;
  ALTER TABLE providers_v3 RENAME TO providers;

  CREATE TABLE task_routes_v3 (
    task TEXT PRIMARY KEY CHECK (task IN ('agent','tts','image_gen','web_search','web_fetch')),
    provider_id INTEGER REFERENCES providers(id) ON DELETE SET NULL,
    fallback_provider_id INTEGER REFERENCES providers(id) ON DELETE SET NULL
  );
  INSERT INTO task_routes_v3 (task, provider_id, fallback_provider_id) SELECT task, provider_id, fallback_provider_id FROM task_routes;
  DROP TABLE task_routes;
  ALTER TABLE task_routes_v3 RENAME TO task_routes;
