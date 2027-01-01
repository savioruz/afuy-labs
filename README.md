# Afuy Labs

Local studio for producing vertical shorts (9:16) in the styles of the
[Lemo-Opuscar](https://github.com/lemomo-ai/lemo-opuscar) library. Setup clones our fork,
[savioruz/lemo-opuscar](https://github.com/savioruz/lemo-opuscar), at a pinned commit
(`scripts/lemo.env`: `REPO` and `PIN`; `LEMO_REPO` overrides the repository), so upstream changes
never reach the studio unannounced. To take an upstream update: sync the fork, set `PIN` in
`scripts/lemo.env`, run `sh scripts/setup.sh` and one test render.
One user, one machine, SQLite, no SaaS.

SvelteKit 3 + Svelte 5, Bun as the task runner/runtime, Carbon Design System
tokens and Carbon icons, SQLite through Node's built-in `node:sqlite`
(Bun implements the same module).

## What works

- **Single-user auth** — first visit creates the only account (scrypt hash,
  httpOnly session cookie); every route except `/login` is guarded.
- **Sidebar dashboard** — Carbon-style shell (no navbar), active job counts,
  review queue count, runtime health, recent videos, real empty states.
- **Style library** — 100 styles imported from the pinned bundle with source,
  licence and attribution. Every save creates an immutable numbered version;
  history shows diff, activate and rollback (rollback appends a new version,
  never rewrites history). Jobs pin the version id.
- **Providers & credentials** — LLM/agent, TTS and image generator; OpenAI-compatible,
  Anthropic and ElevenLabs protocols; per-provider prices; task routes with fallback;
  encrypted keys (AES-256-GCM, key in `data/secret.key`, chmod 600) and only the last
  four characters shown after saving. A test button makes a small request.
- **Videos** — brief + pinned style version + platform preset (TikTok, YouTube Shorts,
  Instagram Reels, editable width/height/fps, and no duration cap — length follows the story); optional music upload;
  narration language and voice. The Brief field has an **AI Recommendations** button:
  one call to the routed agent, grounded in the selected style's STYLE.md excerpt and
  the duration/language, returning a single ≤70-word brief. It fills an empty field;
  with existing text it offers the draft with "Pakai saran / Abaikan".
- **Job pipeline** — stages `preflight → prepare → author → preview → voice → render → mux → finalize`.
  Each stage records status/duration/artifact; retry reuses completed stages and the
  workspace. Cancellation stops the running child process.
  - `author`: one planner, then subagents in parallel (see **Film harness**).
  - `preview`: the opening frame and one still per scene; in review mode the job pauses
    here as `awaiting_review`.
  - `voice`: one TTS clip per line, timeline, SRT, mix at picture length, optional music bed.
  - `render`/`mux`: upstream `core/render/video.mjs` and `core/render/mux.sh` at the
    preset size/fps, with CPU/memory sampling.
- **Review** — storyboard checkpoint, final MP4 player (HTTP Range for seeking),
  captions track, approve / request changes with a note (queues a new job with feedback) /
  archive. Drafts always need a human.
- **Traceability** — style version, provider, model, tokens, TTS characters, images,
  render time, CPU/memory and estimated cost per job; toolchain commit and versions
  recorded per job.
- **Runtime preflight** — ffmpeg 7+, Node 20+, Python 3.11+ with the audio tier,
  headless Chrome launch, bundle presence. Jobs refuse to start when it fails.
- **Migrations** live as SQL files in `src/migrations/NNNN_name.sql`; the file order is
  the version (`PRAGMA user_version` counts applied files, so nothing re-runs). A
  migration that would empty a table which had rows is rolled back instead of applied.
- **TTS voice**: the provider’s `voice` field takes a provider voice id verbatim
  (ElevenLabs 20-character id, or an OpenAI voice name). A per-video voice overrides it.
  “Uji provider” checks the exact voice and synthesizes one short line; a Library voice
  that was not added to the workspace reports `voice_not_found` with that hint.
- **Providers survive a re-created database**: every provider/route/key change also
  writes `data/providers-backup.json` (API keys stay encrypted); an empty provider table
  is refilled from it on startup. Ekspor/impor JSON is available in
  Pengaturan → Providers.
- **Icons** come from `carbon-icons-svelte` through `src/lib/icons.js`
  (semantic name → Carbon component).
- **Settings sections** — `/settings/providers`, `/routes`, `/presets`, `/studio`,
  `/runtime`, `/storage`, each its own page. The submenu lives in the **sidebar**,
  nested under Pengaturan and shown only while a settings page is open; no tab bar
  inside the page.
- **Storage** — data paths, sizes, a cleanup action for old job workspaces, and a
  database backup button (`VACUUM INTO data/backups/`). Migrations run serialised
  (`BEGIN IMMEDIATE`) and copy the database to `studio.db.bak-vN` before changing
  the schema, so a second process or a restart mid-migration cannot corrupt it.
  `bun scripts/restore-from-artifacts.mjs` rebuilds video/job rows from surviving
  job workspaces and MP4s if the database is ever lost.

## Code layout

```
src/internal/
  handlers/          one file per route: read the request, call a service, shape the reply
  modules/<module>/  service.ts     rules and orchestration
                     repository.ts  SQL, files and provider adapters
                     model.ts       types
                     dto.ts         parsing of form and model input
                     prompt.ts      system prompts (authoring, assist, audio)
  shared/            config, database, encryption, small helpers
src/routes/          pages; `+page.server.ts` only re-exports its handler
worker/worker.mjs    claims jobs and runs modules/production
```

A module has only the files it needs. Import it as `#internal/modules/…`.

## Interface language (i18n)

- All UI text, form errors, flash messages and job/worker logs come from the message catalogues in
  `src/lib/i18n/messages/` (`id.ts` is the source of keys, `en.ts` must define every key; a missing
  translation fails the type check). Add a language by adding a catalogue and one entry in
  `src/lib/i18n/locales.ts`.
- Choose the language in **Pengaturan → Studio → Bahasa antarmuka**, the language selector in
  the sidebar, or the one on the login card. It is stored as `ui_language` in `settings` and
  does not change the narration language of videos.
- The current locale is applied to `<html lang>`, dates, duration units and the running worker;
  worker logs follow it from the next job.
- LLM system prompts and model-facing tool feedback stay in English on purpose: they instruct
  the model, they are not interface text.

## Setup

```sh
bun run setup           # set git pre-commit hook (.githooks), clone bundle, bun install, deps + Chrome
bun run dev             # web on http://localhost:5173 and the queue worker
bun run lint            # oxlint check
bun run format:check    # oxfmt check on src/
bun run test:unit       # unit tests only (isolated temp dir)
bun run test            # all tests including integration flows
```

First visit creates the single account. Provider keys are added in
**Pengaturan → Provider**, then routes for `agent` and `tts` (and `image_gen`
for the three ✦ styles).

Requirements: Bun ≥ 1.2 (or Node ≥ 22 for the dev server), ffmpeg/ffprobe 7+,
Node 20+ for the bundle's own tools, Python 3.11+ for audio, and the
chromium-headless-shell installed by the setup script. The bundle is pinned at
commit `439b98af08b0`; updating means pulling a new commit, re-rendering one test
video, and moving the pin.

## Production

```sh
bun run build
PORT=3000 bun ./build/index.js
bun run worker
```

## Verified

- `bun run check` → 0 errors, 0 warnings; `bun run build` passes.
- Browser flows (Orca browser): first-run account, login/logout/guard,
  100-style sync, save version → rollback (v1 → v2 → v3, history intact),
  provider add + encrypted key + masked display + connection test, video create,
  review-mode pause at storyboard, approve-and-continue, final approve,
  request-changes job with feedback, mobile sidebar drawer.
- Renderer: a 9:16 fixture through the real adapter produced a 1080×1920
  H.264/AAC MP4 with `mux.sh`, plus verified narration mix + SRT.
- Real provider run 1: **Bauhaus Shapes**, 15 s, 1080×1920 at 30 fps, agent
  `deepseek/deepseek-v4.1-flash` (OpenAI-compatible) + ElevenLabs `eleven_v4`.
  Result: H.264/AAC, 1.7 MB, mux −14.8 LUFS / −1.5 dBFS true peak;
  author 190.6 s, voice 6.5 s, render 7.5 s (31.5% CPU, 161 MB), 4 narration
  lines, SRT timeline, 661k input / 203k output tokens across two author
  attempts, 170 TTS characters. The first attempt failed because the agent
  imported a file it never wrote; the validator now checks imports in HTML and
  rejects read-only loops, and the repair run passed.
- Real provider run 2: **CRT ASCII Terminal**, 90 s (Instagram Reels),
  14 narration lines spread to 89.2 s, 24.7 MB H.264/AAC, mux −14.8 LUFS /
  −1.5 dBFS. Render 144 s with **1 worker** (3 workers crashed the WebGL
  contexts; 9.3% CPU, 192 MB). 62.7k input / 15.9k output tokens, $0.0189 agent
  cost (prices filled), 732 TTS characters. The agent built the modules but
  stalled on integration; feedback fixed `index.html`, and the author stage was
  locked only after an outside still render passed.
- Real provider run 3: **Scale Zoom Explainer** (`flat-space-explainer`),
  90 s Instagram Reels, portrait verified first from the style demo (all bands
  filled, no letterboxing) and from agent-written storyboard stills. Review mode
  paused the job at `preview`, resume finished voice → render → mux:
  8.4 MB H.264/AAC, mux −14.7 LUFS / −1.5 dBFS, 14 narration lines to 89.2 s,
  render 89 s (1 worker, 9.1% CPU, 189 MB), 220.9k input / 23.6k output tokens,
  $0.0473, 670 TTS characters. Three validator gaps this run exposed are fixed:
  named imports are checked against real module exports, `{language, lines}`
  narration is accepted, and a missing `index.html` now forces the next agent
  turn to write it.
- Production build served under Bun: login page, authenticated dashboard and
  ranged MP4 response (206).

## Channels and topics

- **One niche is one channel**: a YouTube, TikTok or Instagram account (`niches`), with a name,
  optional `@handle`, the platforms it posts to (`niche_platforms` → platform presets), what it is
  about, and its audience. The page is `/niches` (“Channel” in the sidebar).
- **Topics** (`niche_topics`) are what one video is made from. Paste several at once, one per
  line; list markers and repeats are dropped. Status (`inbox | planned | used | dropped`) and
  channel change inline on each row.
- **Classification** (`Klasifikasi`) runs through the routed agent. It reads each channel’s
  description and audience, picks the channel the topic serves or none, and drafts title, brief,
  duration and a reason. It never creates a channel; a suggested name is only shown.
- **Creating a video** from a channel or topic opens `/create/topic` with that channel; the preset
  follows the channel’s first platform. The film planner is told the channel’s subject and
  audience, so the narration speaks to it.
- **End card**: a video made for a channel ends on a card with the channel name, its @handle and,
  when uploaded, its logo beside them (PNG/JPG/WebP up to 2 MB; SVG is refused). The studio draws it
  in the style's palette and fonts after the last word; the tail grows from 2.4 s to 3.6 s to hold it,
  and the storyboard shows it as its last still. The narration is told not to say the channel name.
- **Watermark** (checkbox on the create form, on by default): the channel logo and @handle (or name)
  sit in the top-left corner for the whole film, on a backing in the style's colours. Scenes keep
  their text below it, and the end card covers it at the close.
- Deleting a channel keeps its topics and videos; they lose the link to it and its logo is deleted.

### Trending

- The worker fetches once a day at the configured hour (after the machine is on), or on demand from
  **Pengaturan → Trending**: TikTok Discover (`tiktok trends` general, plus one query per channel
  keyword), and YouTube Charts `shorts_songs` daily. One general LLM call sorts the TikTok videos
  into channels; per-channel results already carry their channel. Quota errors keep the data and
  just skip classification.
- Tables: `trends` (forever, one row per item per day per query/channel; re-fetching the same
  query/day replaces it), `trend_fetches` (ledger), `serpapi_calls` (credits; checked against the
  monthly `serpapi_budget`). Needs an enabled SerpAPI provider (web search route preferred).
- `/create/trending` lists songs (TikTok music + YouTube Shorts songs; button to make a music
  video) and topics/hashtags/videos (save to inbox or create a narrated video), filterable by date,
  platform and channel.

### Music shorts

- `/create/music` makes a picture-only short (kind `music`): no narration, no TTS, no captions, and no
  audio in the MP4. The song is uploaded only for tempo/length analysis and studio preview
  (`uploads/songs/`, deleted with the video); the user adds the same song from the platform
  library when posting. Title + artist are required; topic/brief and mood are optional; without a
  mood the planner researches what the song is about (never quotes lyrics).
- Tempo is estimated in Node from a decoded mono signal (onset envelope + autocorrelation, 60–180
  BPM). With **Sinkronkan potongan adegan** checked and a file present, scenes are cut on the beat
  grid (variable integer beats summing to the film); otherwise the film is split into 16 even
  units. The checkbox is disabled without a file.
- Duration: typed by the user, or taken from the song (capped by `music_max_duration` in
  Pengaturan → Studio, default 60 s). The browser fills it when a file is chosen.
- The planner submits a music plan (no narration lines; scenes with `beats`, mood, optional
  photos), the same art and scene subagents draw it, and the stage cuts on `s.beats` /
  `s.bpm` / `s.beatLen`. Pipeline: voice is skipped, mux copies the rendered picture as the
  final MP4. The video page shows the song (preview player, BPM, sync, mood).
- Same optional user photos / photo source as narrated videos, watermark and end card.

### Tests

- `bun run test` runs unit tests plus two integration flows (`test/integration.test.ts`). Each flow
  runs in its own Bun process against a fresh database in a temporary data folder and local HTTP
  mocks, never the studio database:
  - `test/flows/trending-flow.ts` — mock SerpAPI + mock classifying model: fetch, per-channel
    keyword, batch classification, filters, same-day skip, budget stop, save-to-inbox, and creating
    a music video from a trending song.
  - `test/flows/music-flow.ts` — generated 120 BPM click track: duration cap from
    `music_max_duration`, no-file music creation, and the real pipeline (preview stills, render,
    picture-only final MP4, beat-grid timing).

## Custom styles and characters

- Create a custom style on **Style**, or duplicate a bundled style from its detail page. Custom
  versions stay independent of bundle updates. The example **Everyday Sitcom Toon** is created
  when the Styles page is opened after the bundled `scifi-toon` style is available.
- **Karakter** manages a shared character library. A channel may select a default character;
  **Topik** and **Musik** can override it or select none. Each video pins the selected character
  version so later edits or deletion do not change the character used for its revisions.
- Bang Jo is a built-in canvas rig with a fixed appearance and six expressions. For a different
  appearance, upload transparent PNG/WebP sprites; an idle sprite is required. Reference images
  can be uploaded or generated through the configured image generator. They supply a preview
  and extracted colours, but do not automatically change the rig or become sprites.

## Film harness

```
planner ─▶ plan.json ─┬─▶ pictures (studio)  ─┐
                      └─▶ art agent: art.js  ─┴─▶ scene agents: scenes/<id>.js ─▶ check ─▶ repair
```

- **Planner**: researches the brief, then submits narration, pictures, scenes and the art
  direction as one structured plan. A plan is refused, with every problem listed, when a line
  has no scene, the film does not open on a picture, or it searched the web without opening a page.
- **Subagents** start as soon as the plan is accepted. Each owns exactly one file, so they
  never wait for or overwrite each other. *Pengaturan → Studio → Subagent paralel* (1–8,
  default 4) sets how many scenes are drawn at once; lower it when the provider answers 429.
- **The studio owns the integration**: page, clock, scene changes, text fitting, photo
  loading and captions (`authoring/runtime/`). Agents only fill in `draw(s)`.
- **Every save is checked in the real renderer** and the verdict is the tool's reply. Crashes,
  blank scenes, missing photos and an opening too dark for a phone must be fixed. Cut-off, overlapping or tiny text, spoken
  figures that are not shown, empty frames and standstills are sent back too, and
  accepted after three rounds.
- **Model replies are streamed**, because a proxy such as Cloudflare drops a request that stays
  silent for about two minutes (HTTP 524). A reply may take 7 minutes (`STUDIO_LLM_TIMEOUT_MS`),
  is then retried once, and is dropped at once when the job is cancelled.
- **Retries resume**: finished scenes are kept. A revision replans and redraws only what changed.

## Motion kit

- The stage gives every scene cartoon and 2.5D tools, so agents do not rebuild them per scene:
  `s.figure` (a jointed person with named actions and moods, fixed bone lengths and a hand that
  reaches a prop), `s.depth` (planes of a layered set that share one camera), `s.trace` (a line that
  draws itself), `s.twos` (12 drawings a second) and `s.spring`.
- The planner picks one transition per film: `cut`, `dissolve`, `push`, `wipe`, `slide`, `zoom` or
  `iris`.
- **Stickman Notebook** and **Layered Cartoon 2.5D** are editable example styles written for these
  tools. They are created when the Styles page is opened.
- `s.figure` is the supporting cast. The character chosen for a video is still drawn by the studio.

## 3D world and visual review

- A film has a medium: `photo` (unchanged), `cartoon`, or `world`: 2D people with thick outlines and
  toon-shaded 3D sets, lit by six light presets, built from a library of 53 everyday props, with a real
  camera. A scene whose file exports `set(w)` builds its world once and places it every frame with
  `s.world(camera, place)`. Three.js ships inside the Lemo-Opuscar bundle and is loaded only for world films.
- In cartoon and world films, people are always drawn by the stage. Generated pictures carry a no-people
  suffix, and the first scene no longer needs a picture.
- People gained `from` transitions (anticipation, overshoot, settle), builds, hair styles, outfits,
  glasses, a cel shade side, seven more actions and better walk and run cycles.
- A film uses 2 to 4 transitions; each scene can choose how it comes in.
- After a scene passes the checks, a reviewer that can see images receives three stills (12, 50, 85
  percent, before the channel end card) and one of the previous scene, and may send at most four concrete
  findings, each a must or advice. Only a must causes a repair; every repair is reviewed again, for at
  most two repairs per scene. All findings are in the job log. A repair that fails gives the earlier working version back. A provider that cannot read images
  skips the review with a log line.
- A drawing agent ends its job with `finish`. A clean save alone does not, so a repair can take several edits.
- The checker also reports planned on-screen texts that never appear and walls that float.
- `w.sign` keeps transparent paint see-through, and `sign.paint()` draws animated charts and screens on
  a board inside the 3D set.
- **Cartoon World 3D** is a third editable example style for this medium.

## Creating a video

- The sidebar groups the create flows under **Buat video** (Create video). Stage 1 ships
  **Topik** (`/create/topic`); Link, Trending and Musik follow as separate pages.
- **Rekomendasi input foto (opsional)** on the topic form accepts up to 6 photos, each uploaded
  or pasted as a link (PNG/JPG/WebP, 10 MB, shortest side 200 px; links are downloaded when the
  video is saved because image links expire and are kept under `data/uploads/photos/`).
  Captions are optional.
- **Photo source**: "Foto saya + tambahan dari web" (default) uses the user's photos first and
  lets the planner add web pictures only for uncovered subjects; "Foto saya saja" allows no
  web pictures at all (other pictures are drawn in code) and requires at least one photo.
- In the film plan the user photos are fixed entries `user1`, `user2`, …: they come first in
  `images`, `images[0]` (the opening picture) is `user1`, and every one must be shown large in a
  scene. The studio copies them into the job workspace; the planner never searches for them.
- Uploads on the production build need `BODY_SIZE_LIMIT` raised (the `start` script sets 80M);
  adapter-node otherwise rejects bodies over 512 KB with 413.

### From a video link

- `/create/link` reads a TikTok or YouTube (incl. Shorts, youtu.be) link: the video page first
  (free: oEmbed/HTML, TikTok's embedded page state), SerpAPI as fallback (`youtube_video` or a
  Google search for the URL; recorded in `serpapi_calls`). It keeps author, title, caption,
  hashtags, music and length.
- The classifier places the idea in a channel and drafts title, brief and duration (editable);
  only the idea/hook is taken, never the reference caption. The draft is stored as an inbox topic
  with `source_url`, `brief` and `duration_s`.
- Two actions: **Simpan ke inbox** or **Buat video sekarang** (creates the topic and opens
  `/create/topic` prefilled).

## Pictures in films

- Every film opens on a picture that covers at least half of the frame within the first second.
  The studio fetches the pictures itself, so this does not depend on an agent remembering to.
- The planner picks *search* for real subjects and *generate* for what no photo can show. The
  other source is the fallback. When neither delivers, the job log says so and the scene is drawn
  without the picture.
- **Image search** (`image_search` route): SerpAPI, SearXNG, Tavily or Brave, else the
  `web_search` provider. Short results are topped up with the photos that the best web pages
  advertise. The source page of every photo is credited in `sources.json`.
- **Image generator** (`image_gen` route): OpenAI-compatible `/images/generations`, or
  **Replicate** with the model as `owner/name`. Only the three ✦ styles require the route.
- Photos are chosen by title, size and brightness; nothing looks at their content. Check them in
  the storyboard review.

## Behaviour notes

- **Film length follows the audio**: `timing.js` (studio-owned) exports `DUR` and `LINES`;
  after the narration is synthesized the studio rewrites it as last spoken word + 2.4 s
  tail, and the page renders to that value. The target duration is a hint — the film can
  come out slightly longer or shorter, and narration is never cut.
- **Background score**: with `music_mode = auto`, ElevenLabs Music (`/v1/music`,
  `music_v1`, instrumental) composes a score as long as the film; leading/trailing
  silence is trimmed so the loop is seamless, the mix ducks it to −16 dB with a 1.6 s
  fade-out. A failed generation warns and ships the film without music.
- **Web research** is its own pair of provider kinds, routed like every other task:
  - `web_search`: **SearXNG** (self-hosted, no key), Tavily, Brave, Exa `/search`,
    **SerpAPI** (Google organic results; `google_images` also feeds image search), a
    **gateway** (`POST {base}/search` → `{results:[…]}`, Bearer key, per-call
    `usage.search_cost_usd` recorded into the job cost), or an
    **OpenAI-compatible** endpoint that hosts the Responses API `web_search` tool
    (citations become results; needs a search-capable model such as `gpt-5-search-api`).
  - `web_fetch`: **Firecrawl** `/v2/scrape`, Exa `/contents`, Jina Reader (no key), a
    **gateway** (`POST {base}/web/fetch` → `{title, content:{text}}`, `usage.fetch_cost_usd`
    recorded), or the built-in fetcher when the route is empty. There is no OpenAI “fetch this URL” tool,
    so the openai protocol is not offered for fetch; kinds only accept protocols they
    can actually execute (`src/lib/providerCatalogue.js`).
  Without a configured provider the tools fall back to keyless DuckDuckGo Lite and
  Wikipedia, so research works out of the box. Fetches are public http(s) only with
  2 MB / 12k-character limits and private addresses refused, on every redirect. The planner has
  8 searches and 5 page reads; the video page lists the result as “Sumber fakta”.
- Platform presets set width/height/fps only. There is **no duration cap**: the length
  comes from the brief (5–600 s) so the film is never cut to fit a platform.
- `data/backups/` keeps database snapshots; media stays under `data/videos`, `data/jobs`
  and `data/styles`. Copy `data/secret.key` together with any backup of `studio.db`.
- Backups use `VACUUM INTO`, so a backup is one self-contained file even while the live
  database keeps rows in its WAL. The app refuses to start if the database is empty while
  `data/jobs`/`data/videos` still hold artefacts, instead of silently seeding a new one.
- Only one worker may run: `data/worker.lock` holds its pid and a second worker exits.
- Start the app with `bun run dev` and `bun run worker`. Restarting these through Orca's
  service wrapper (`o2ctl services restart <dev service>`) recreated `data/studio.db` in the
  worktree during testing; the plain commands keep the database intact.

- Timing/music path, end to end without an LLM: a project with 13 cached narration
  clips, `timing.js` and a generated ElevenLabs score rendered 75.0 s of picture from
  `DUR`, mixed 75.0 s of audio and muxed a 75.0 s film at −14.9 LUFS / −1.5 dBFS.
  With a 40 s hint and the same clips the film came out 71.7 s (audio wins, nothing cut).
- Web tools: live `web_search` (DuckDuckGo Lite / Wikipedia) and `web_fetch` returned
  real pages; an agent run wrote `sources.json` citing GE Haliade-X (107 m blades) and
  the video page renders it as “Sumber fakta”.

## Not verified yet

- A different agent model (upstream guarantees style fidelity on Claude with
  high effort; both runs used a flash model) and the three ✦ styles.
- Rendering WebGL-heavy styles with more than one worker; use
  `render_workers = 1` for CRT-like styles on this machine.
- TTS unit price is still 0, so the cost estimate covers the agent but not
  ElevenLabs. Set it in Pengaturan → Provider.
- One complete film with research + score has not finished on the current flash model:
  request latencies of 2–10 minutes (with timeouts) made a 60 s job stall in `author`,
  so it was cancelled. The pipeline pieces are verified individually above.
- 9:16 behaviour of the 100 demos is not audited per style.
- Publish, batch, scheduling, research/memory modules (later phases).

## Notes

- Library code is MIT; style documents and prompts are CC BY-NC 4.0. Keep the
  “Lemo-Opuscar by Lemomo (LemoLab)” attribution; commercial use needs their
  licence for the docs.
- `data/secret.key` decrypts provider credentials. Back up `data/` together with
  `studio.db`; losing the key makes stored keys unreadable.
- Dev HMR websocket may log a failed connection under some embedded browsers;
  pages still load and server actions work. Use `bun run dev` and reload after
  edits if HMR is unavailable.

- **Voice, text and captions share one clock**: `prepareVoice` measures the real pauses in
  every TTS clip (`silencedetect`), `timing.js` publishes `DUR`, `LINES` and `FACTS`
  (each spoken figure with the window it is said in), and caption cues snap their
  boundaries to those pauses instead of guessing from character counts.
- **Captions are studio-owned** (`modules/captions`): lines wrap and shrink to fit the frame and a
  number never loses its unit. *Pengaturan → Studio → Caption* turns them off.
