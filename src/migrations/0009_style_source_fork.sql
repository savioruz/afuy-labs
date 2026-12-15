-- The studio now clones the library from our fork; style pages link the files used there.
UPDATE styles SET source_url = replace(source_url, 'https://github.com/lemomo-ai/lemo-opuscar/', 'https://github.com/savioruz/lemo-opuscar/')
WHERE source_url LIKE 'https://github.com/lemomo-ai/lemo-opuscar/%';
