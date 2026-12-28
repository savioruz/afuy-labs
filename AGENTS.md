# Afuy Labs

Local SvelteKit 3 + SQLite studio that turns a brief into a narrated 9:16 short through the pinned Lemo-Opuscar bundle. README.md describes the features, the film harness and the pipeline; read it before changing behaviour.

Talk to the user in Indonesian, tersely. Interface copy is Indonesian first.

## Code layout

- `src/internal/modules/<module>/`: `service.ts` rules and orchestration, `repository.ts` SQL, files and provider adapters, `model.ts` types, `dto.ts` parsing of form and model input, `prompt.ts` LLM prompts. A module has only the files it needs; SQL lives only in repositories.
- `src/internal/handlers/<route>.ts` holds load and actions; `src/routes/**/+page.server.ts` and `+server.ts` only re-export them. Handlers use `satisfies Actions` / `satisfies ServerLoad` so page types infer.
- `src/internal/shared/`: config, database, encryption, errors, i18n.
- The film page is studio-owned (`modules/authoring/runtime/`, `modules/captions/runtime/`): the stage loads scenes, owns clock, captions, end card and watermark. Agents write only `src/art.js` and `src/scenes/<id>.js` in a job workspace.
- `vendor/lemo-opuscar` is the upstream bundle, used as is. Its repository and commit live in `scripts/lemo.env`; a bump changes `PIN` there and runs `sh scripts/setup.sh`.

## Conventions

- TypeScript strict with `.ts` import specifiers and `import type` for types. Export a named type from the owning module as the contract, instead of `ReturnType<typeof fn>`.
- Write a helper function when it names a real contract or has three or more callers; otherwise inline the expression.
- Schema changes are a new `src/migrations/NNNN_name.sql`, numbered after the latest. Applied migrations stay as they are.
- Every user-facing string goes through the catalogues in `src/lib/i18n/messages/`: `id.ts` is the source of keys and `en.ts` must define each one. Server code throws `AppError(key, params)`; job log lines shown in the UI use `t(key)`; terminal-only output (console logs, CLI scripts, hooks, build scripts, desktop shell) and code comments are plain English and never use the catalogues. LLM prompts, tool descriptions and checker feedback to the model stay in English.
- A replaced API is a clean cutover: migrate every caller and delete the old code.

## Working on the running studio

- The user runs `bun run dev` (web + worker) themselves. After server or worker changes, tell them to restart it; a new migration also runs only then.
- Opening the database runs pending migrations. Test against a copy: `STUDIO_DATA=/tmp/<dir> STUDIO_SECRET_KEY_FILE=data/secret.key`, seeded with `VACUUM INTO` from `data/studio.db`. Run tests the same way: `STUDIO_DATA=/tmp/<dir> bun test test`.
- In ad-hoc SQL, quote strings with single quotes; SQLite reads double-quoted text as a column name.
- Check pages in the Orca browser. A test server is `bun run build`, then `STUDIO_DATA=... PORT=<port> ORIGIN=http://localhost:<port> bun ./build/index.js`.
- Verify with `bun run check` (svelte-check plus `scripts/check-js.mjs`), the relevant tests and `bun run build`. Film changes are proven in the real renderer: run `core/render/page.mjs` from inside `vendor/lemo-opuscar` on a copy of a job workspace.
