CREATE TABLE users (
    id INTEGER PRIMARY KEY,
    username TEXT NOT NULL UNIQUE,
    password_hash TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );
  CREATE TABLE sessions (
    token TEXT PRIMARY KEY,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    expires_at TEXT NOT NULL
  );

  CREATE TABLE settings (key TEXT PRIMARY KEY, value TEXT NOT NULL);

  CREATE TABLE styles (
    id INTEGER PRIMARY KEY,
    slug TEXT NOT NULL UNIQUE,
    name TEXT NOT NULL,
    name_cn TEXT,
    category TEXT,
    film TEXT,
    line TEXT,
    uses TEXT NOT NULL DEFAULT '[]',
    needs TEXT NOT NULL DEFAULT '[]',
    requires_image_gen INTEGER NOT NULL DEFAULT 0,
    source_url TEXT,
    license TEXT,
    attribution TEXT,
    synced_at TEXT NOT NULL DEFAULT (datetime('now'))
  );
  CREATE TABLE style_versions (
    id INTEGER PRIMARY KEY,
    style_id INTEGER NOT NULL REFERENCES styles(id) ON DELETE CASCADE,
    version_no INTEGER NOT NULL,
    content_ref TEXT NOT NULL,
    content_hash TEXT NOT NULL,
    change_note TEXT NOT NULL DEFAULT '',
    source_version_id INTEGER REFERENCES style_versions(id),
    is_active INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    UNIQUE(style_id, version_no)
  );
  CREATE INDEX style_versions_style ON style_versions(style_id, version_no DESC);
  CREATE TABLE style_assets (
    id INTEGER PRIMARY KEY,
    style_version_id INTEGER NOT NULL REFERENCES style_versions(id) ON DELETE CASCADE,
    path TEXT NOT NULL,
    hash TEXT NOT NULL
  );

  CREATE TABLE platform_presets (
    id INTEGER PRIMARY KEY,
    name TEXT NOT NULL UNIQUE,
    width INTEGER NOT NULL,
    height INTEGER NOT NULL,
    fps INTEGER NOT NULL,
    max_duration_s INTEGER NOT NULL,
    enabled INTEGER NOT NULL DEFAULT 1
  );

  CREATE TABLE providers (
    id INTEGER PRIMARY KEY,
    kind TEXT NOT NULL CHECK (kind IN ('agent','tts','image_gen')),
    protocol TEXT NOT NULL DEFAULT 'openai' CHECK (protocol IN ('openai','anthropic','elevenlabs')),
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
  CREATE TABLE credentials (
    id INTEGER PRIMARY KEY,
    provider_id INTEGER NOT NULL UNIQUE REFERENCES providers(id) ON DELETE CASCADE,
    secret_enc TEXT NOT NULL,
    key_id TEXT NOT NULL,
    last4 TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'unchecked' CHECK (status IN ('unchecked','ok','error')),
    last_checked_at TEXT
  );
  CREATE TABLE task_routes (
    task TEXT PRIMARY KEY CHECK (task IN ('agent','tts','image_gen')),
    provider_id INTEGER REFERENCES providers(id) ON DELETE SET NULL,
    fallback_provider_id INTEGER REFERENCES providers(id) ON DELETE SET NULL
  );

  CREATE TABLE videos (
    id INTEGER PRIMARY KEY,
    style_version_id INTEGER NOT NULL REFERENCES style_versions(id),
    preset_id INTEGER REFERENCES platform_presets(id),
    title TEXT NOT NULL,
    brief TEXT NOT NULL,
    settings TEXT NOT NULL DEFAULT '{}',
    status TEXT NOT NULL DEFAULT 'draft'
      CHECK (status IN ('draft','queued','running','awaiting_review','ready_for_review','changes_requested','approved','archived','failed','cancelled')),
    output_path TEXT,
    poster_path TEXT,
    review_note TEXT,
    error_safe TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE jobs (
    id INTEGER PRIMARY KEY,
    video_id INTEGER REFERENCES videos(id) ON DELETE CASCADE,
    kind TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'queued'
      CHECK (status IN ('queued','running','awaiting_review','done','failed','cancelled')),
    stage TEXT,
    attempt INTEGER NOT NULL DEFAULT 1,
    payload TEXT NOT NULL DEFAULT '{}',
    log TEXT NOT NULL DEFAULT '',
    error_safe TEXT,
    cost_estimate REAL NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    started_at TEXT,
    finished_at TEXT
  );
  CREATE INDEX jobs_status ON jobs(status, id);
  CREATE TABLE job_stages (
    id INTEGER PRIMARY KEY,
    job_id INTEGER NOT NULL REFERENCES jobs(id) ON DELETE CASCADE,
    name TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'running' CHECK (status IN ('running','done','failed')),
    artifact_ref TEXT,
    duration_ms INTEGER,
    started_at TEXT,
    finished_at TEXT
  );
  CREATE INDEX job_stages_job ON job_stages(job_id, id);
  CREATE TABLE render_stats (
    job_id INTEGER PRIMARY KEY REFERENCES jobs(id) ON DELETE CASCADE,
    render_ms INTEGER,
    cpu REAL,
    mem_mb REAL,
    tokens_in INTEGER NOT NULL DEFAULT 0,
    tokens_out INTEGER NOT NULL DEFAULT 0,
    tts_chars INTEGER NOT NULL DEFAULT 0,
    images INTEGER NOT NULL DEFAULT 0
  );
  CREATE TABLE assets (
    id INTEGER PRIMARY KEY,
    video_id INTEGER NOT NULL REFERENCES videos(id) ON DELETE CASCADE,
    kind TEXT NOT NULL,
    path TEXT NOT NULL,
    hash TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  INSERT INTO platform_presets (name, width, height, fps, max_duration_s) VALUES
    ('TikTok', 1080, 1920, 30, 60),
    ('YouTube Shorts', 1080, 1920, 30, 60),
    ('Instagram Reels', 1080, 1920, 30, 90);

  INSERT INTO settings (key, value) VALUES
    ('concurrency', '1'),
    ('review_mode', 'true'),
    ('default_preset_id', '1'),
    ('default_language', 'id'),
    ('render_workers', '3'),
    ('default_tts_voice', 'alloy'),
    ('music_volume_db', '-16'),
    ('authoring_mode', '"agent"'),
    ('music_mode', '"auto"');
