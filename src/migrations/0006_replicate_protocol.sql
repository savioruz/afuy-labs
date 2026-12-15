-- Replicate is not OpenAI-compatible: it has its own predictions API and now its own protocol.
UPDATE providers SET protocol = 'replicate' WHERE kind = 'image_gen' AND base_url LIKE '%api.replicate.com%';
