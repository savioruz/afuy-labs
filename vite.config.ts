import adapter from '@sveltejs/adapter-node';
import { sveltekit } from '@sveltejs/kit/vite';
import { optimizeCss, optimizeImports } from 'carbon-preprocess-svelte';
import { defineConfig, loadEnv } from 'vite';

// SvelteKit 3 takes its config here (svelte.config.js is no longer supported).
// The server code reads process.env (shared with the worker), so copy our variables in from .env during dev.
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  for (const k of Object.keys(env)) {
    if (/^(STUDIO_|LEMO_|FFMPEG_)/.test(k)) process.env[k] ??= env[k];
  }
  return {
    // optimizeImports rewrites Carbon barrel imports (faster dev); optimizeCss drops unused Carbon CSS in builds.
    plugins: [sveltekit({ adapter: adapter(), preprocess: [optimizeImports()] }), optimizeCss()]
  };
});
