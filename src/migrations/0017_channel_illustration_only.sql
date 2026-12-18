ALTER TABLE niches ADD COLUMN illustration_only INTEGER NOT NULL DEFAULT 0 CHECK (illustration_only IN (0, 1));
UPDATE niches SET illustration_only = 1 WHERE handle = '@sobattongkrongan';
