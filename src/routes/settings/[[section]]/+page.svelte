<script lang="ts">
  import Icon from '#lib/components/Icon.svelte';
  import { KEYLESS_PROTOCOLS, KIND_LABELS, PROTOCOL_LABELS, protocolsFor } from '#lib/providerCatalogue.js';

  let { data, form } = $props();
  const section = $derived(data.section);
  const SECTIONS = [
    { id: 'providers', label: 'Providers' },
    { id: 'routes', label: 'Routes' },
    { id: 'presets', label: 'Presets' },
    { id: 'studio', label: 'Studio' },
    { id: 'runtime', label: 'Runtime' },
    { id: 'storage', label: 'Storage' }
  ];

  const current = $derived(SECTIONS.find((item) => item.id === section)?.label ?? 'Provider');
  type ProtocolOption = [string, string];
  const protocolOptions = (kind: string): ProtocolOption[] =>
    protocolsFor(kind).map((value) => [value, PROTOCOL_LABELS[value] ?? value]);
  let kindDraft = $state('agent');
  const providersByKind = (kind: string) => data.providers.filter((provider) => provider.kind === kind);
  const route = (task: string) => data.routes.find((item) => item.task === task);
  const bytes = (n: number) => (n >= 1024 ** 3 ? `${(n / 1024 ** 3).toFixed(1)} GB` : n >= 1024 ** 2 ? `${(n / 1024 ** 2).toFixed(0)} MB` : `${Math.round(n / 1024)} KB`);
  const test = $derived(form?.test ?? null);
</script>

<svelte:head><title>Pengaturan · Afuy Webkit</title></svelte:head>

<div class="page-head">
  <div class="titles">
    <h1>Pengaturan · {current}</h1>
    <p class="sub">Semua perubahan berlaku untuk job berikutnya.</p>
  </div>
</div>

{#if form?.ok}<div class="banner ok" role="status"><Icon name="checkmark--filled" /><div class="banner-body">{form.ok}</div></div>{/if}
{#if form?.error}<div class="banner error" role="alert"><Icon name="warning--filled" /><div class="banner-body">{form.error}</div></div>{/if}

{#if section === 'providers'}
<!-- ───────────── providers ───────────── -->
<div>
  <div class="section-head"><h2>Provider</h2><span class="mute small">secret disimpan terenkripsi, terpisah dari database</span></div>

  {#if data.providers.length === 0}
    <div class="banner warn">
      <Icon name="information" />
      <div class="banner-body">Belum ada provider. Tambahkan minimal satu LLM/agent dan satu TTS sebelum membuat shorts.</div>
    </div>
  {:else}
    <div class="stack">
      {#each data.providers as provider}
        <details class="panel">
          <summary style="padding:12px 16px;cursor:pointer;display:flex;gap:10px;align-items:center;flex-wrap:wrap">
            <span class="dot {provider.enabled ? (provider.credential_status === 'ok' ? 'ok' : provider.credential_status === 'error' ? 'bad' : 'warn') : ''}"></span>
            <b>{provider.label}</b>
            <span class="tag gray">{KIND_LABELS[provider.kind]}</span>
            <span class="mute small mono">{provider.protocol} · {provider.model}</span>
            <span class="spacer"></span>
            {#if provider.last4}
              <span class="mute small mono">key ••••{provider.last4} ({provider.credential_status})</span>
            {:else}
              <span class="tag yellow">belum ada key</span>
            {/if}
          </summary>
          <div class="panel-body" style="border-top:1px solid var(--border)">
            <form method="POST" action="?/updateProvider">
              <input type="hidden" name="id" value={provider.id} />
              <div class="form-grid">
                <div class="field"><label for="label-{provider.id}">Label</label><input id="label-{provider.id}" name="label" value={provider.label} required /></div>
                <div class="field"><label for="protocol-{provider.id}">Protokol</label>
                  <select id="protocol-{provider.id}" name="protocol">
                    {#each protocolOptions(provider.kind) as [value, label]}
                      <option value={value} selected={provider.protocol === value}>{label}</option>
                    {/each}
                  </select>
                </div>
                <div class="field full"><label for="baseUrl-{provider.id}">Base URL</label><input id="baseUrl-{provider.id}" name="baseUrl" value={provider.base_url} required /></div>
                <div class="field"><label for="model-{provider.id}">Model</label><input id="model-{provider.id}" name="model" value={provider.model} /></div>
                <div class="field"><label for="voice-{provider.id}">Voice (TTS, opsional)</label><input id="voice-{provider.id}" name="voice" value={provider.voice ?? ''} /></div>
                <div class="field"><label for="priceIn-{provider.id}">Harga input ($ / 1M token)</label><input id="priceIn-{provider.id}" name="priceIn" type="number" step="0.01" min="0" value={provider.price_in} /></div>
                <div class="field"><label for="priceOut-{provider.id}">Harga output ($ / 1M token)</label><input id="priceOut-{provider.id}" name="priceOut" type="number" step="0.01" min="0" value={provider.price_out} /></div>
                <div class="field"><label for="priceUnit-{provider.id}">Harga per 1k karakter / gambar ($)</label><input id="priceUnit-{provider.id}" name="priceUnit" type="number" step="0.0001" min="0" value={provider.price_unit} /></div>
                <div class="field" style="justify-content:flex-end">
                  <label class="check"><input type="checkbox" name="enabled" checked={provider.enabled === 1} /> <span>Aktif</span></label>
                </div>
              </div>
              <p style="margin-top:12px"><button class="btn sm">Simpan perubahan</button></p>
            </form>

            <hr class="divider" />

            <div class="form-grid">
              <form method="POST" action="?/saveKey">
                <input type="hidden" name="id" value={provider.id} />
                <div class="field">
                  <label for="secret-{provider.id}">API key {#if provider.last4}<span class="mute">— tersimpan ••••{provider.last4}</span>{/if}</label>
                  <input id="secret-{provider.id}" name="secret" type="password" autocomplete="off" placeholder="tempel key baru untuk mengganti" required />
                  <span class="hint">Setelah disimpan, hanya 4 karakter terakhir yang bisa dilihat.</span>
                </div>
                <p style="margin-top:8px"><button class="btn secondary sm">Simpan key</button></p>
              </form>

              <div>
                <span class="label">Uji provider</span>
                <p class="hint" style="margin:4px 0 8px">Satu permintaan kecil sesuai jenis provider: model, sintesis satu kalimat, pencarian, atau ambil halaman.</p>
                <div class="btn-row">
                  <form method="POST" action="?/testProvider">
                    <input type="hidden" name="id" value={provider.id} />
                    <button class="btn ghost sm" disabled={!provider.last4 && !KEYLESS_PROTOCOLS.includes(provider.protocol)}><Icon name="plug" /> Uji koneksi & key</button>
                  </form>
                  <form method="POST" action="?/deleteProvider">
                    <input type="hidden" name="id" value={provider.id} />
                    <button class="btn danger sm"><Icon name="trash-can" /> Hapus</button>
                  </form>
                </div>
                {#if test && test.id === provider.id}
                  <div class="banner {test.ok ? 'ok' : 'error'}" style="margin-top:10px" role="status">
                    <Icon name={test.ok ? 'checkmark--filled' : 'warning--filled'} />
                    <div class="banner-body">{test.detail}</div>
                  </div>
                {/if}
              </div>
            </div>
          </div>
        </details>
      {/each}
    </div>
  {/if}

  <details class="panel" style="margin-top:16px">
    <summary style="padding:12px 16px;cursor:pointer"><b><Icon name="add" size={16} /> Tambah provider</b></summary>
    <div class="panel-body" style="border-top:1px solid var(--border)">
      <form method="POST" action="?/addProvider">
        <div class="form-grid">
          <div class="field"><label for="kind">Jenis</label>
            <select id="kind" name="kind" bind:value={kindDraft}>
              {#each Object.entries(KIND_LABELS) as [value, label]}
                <option value={value}>{label}</option>
              {/each}
            </select>
          </div>
          <div class="field"><label for="protocol">Protokol</label>
            <select id="protocol" name="protocol">
              {#each protocolOptions(kindDraft) as [value, label]}
                <option value={value}>{label}</option>
              {/each}
            </select>
            <span class="hint">Search: SearXNG / Tavily / Brave / Exa / SerpAPI / OpenAI (Responses web_search) / Gateway. Fetch: Firecrawl / Exa / Jina / Gateway.</span>
          </div>
          <div class="field"><label for="label">Label</label><input id="label" name="label" placeholder="mis. Claude Sonnet" required /></div>
          <div class="field"><label for="model">Model</label><input id="model" name="model" placeholder="claude-sonnet-4-5 / gpt-4o-mini-tts / gpt-image-1" /></div>
          <div class="field full"><label for="baseUrl">Base URL</label><input id="baseUrl" name="baseUrl" placeholder="https://api.anthropic.com" required /></div>
          <div class="field"><label for="voice">Voice default (TTS, opsional)</label><input id="voice" name="voice" placeholder="alloy" /></div>
        </div>
        <p style="margin-top:12px"><button class="btn">Tambah provider</button></p>
      </form>
    </div>
  </details>


  </div>
  <div class="panel" style="margin-top:16px">
    <div class="panel-head"><h2>Backup provider</h2><span class="mute small">di luar database</span></div>
    <div class="panel-body">
      <p class="mute small" style="margin-top:0">
        Providers, route, dan API key terenkripsi juga disimpan di <span class="mono">data/providers-backup.json</span> setiap kali diubah,
        lalu dipulihkan otomatis bila tabel provider kosong. Ekspor untuk pindah mesin; impor untuk memuat ulang.
      </p>
      {#if data.providerBackup}
        <p class="mute small">Backup terakhir: {data.providerBackup.exportedAt ?? '—'} · {data.providerBackup.providers} provider · {data.providerBackup.credentials} key</p>
      {:else}
        <p class="mute small">Belum ada berkas backup; dibuat setelah provider pertama disimpan.</p>
      {/if}
      <div class="btn-row">
        <a class="btn secondary sm" href="/settings/providers/export"><Icon name="download" /> Ekspor JSON</a>
      </div>
      <hr class="divider" />
      <form method="POST" action="?/importProviders" enctype="multipart/form-data">
        <div class="field">
          <label for="providers-file">Impor providers</label>
          <input id="providers-file" name="file" type="file" accept="application/json,.json" required />
        </div>
        <label class="check" style="margin-top:8px">
          <input type="checkbox" name="replace" />
          <span>Ganti semua provider &amp; route yang ada <span class="hint">Tanpa ini, provider dengan id sama diperbarui.</span></span>
        </label>
        <p style="margin-top:8px"><button class="btn ghost sm"><Icon name="upload" /> Impor</button></p>
      </form>
    </div>
  </div>

    {:else if section === 'routes'}
<!-- routes -->
<div>
  <div class="panel">
    <div class="panel-head"><h2>Route tugas</h2><span class="mute small">fallback dipakai bila provider utama tidak aktif atau tanpa key</span></div>
    <div class="panel-body">
      <form method="POST" action="?/saveRoutes">
        <div class="stack">
          {#each Object.entries(KIND_LABELS) as [task, label]}
            <div class="field-row">
              <div class="field" style="flex:1 1 200px">
                <label for="primary-{task}">{label} — utama</label>
                <select id="primary-{task}" name="primary_{task}">
                  <option value="">— tidak ada —</option>
                  {#each providersByKind(task) as provider}
                    <option value={provider.id} selected={route(task)?.provider_id === provider.id}>{provider.label}</option>
                  {/each}
                </select>
              </div>
              <div class="field" style="flex:1 1 200px">
                <label for="fallback-{task}">Fallback</label>
                <select id="fallback-{task}" name="fallback_{task}">
                  <option value="">— tidak ada —</option>
                  {#each providersByKind(task) as provider}
                    <option value={provider.id} selected={route(task)?.fallback_provider_id === provider.id}>{provider.label}</option>
                  {/each}
                </select>
              </div>
            </div>
          {/each}
        </div>
        <p style="margin-top:12px"><button class="btn">Simpan route</button></p>
      </form>
    </div>
  </div>
</div>




    {:else if section === 'presets'}
<!-- ───────────── presets ───────────── -->
<div>
  <div class="section-head"><h2>Preset platform</h2><span class="mute small">batas per platform disimpan sebagai konfigurasi</span></div>
  <div class="stack">
    {#each data.presets as preset}
      <form method="POST" action="?/savePreset" class="card">
        <input type="hidden" name="id" value={preset.id} />
        <div class="field-row">
          <div class="field" style="flex:0 1 180px"><span class="label">{preset.name}</span></div>
          <div class="field"><label for="w-{preset.id}">Lebar</label><input id="w-{preset.id}" name="width" type="number" value={preset.width} min="256" max="4096" step="2" required /></div>
          <div class="field"><label for="h-{preset.id}">Tinggi</label><input id="h-{preset.id}" name="height" type="number" value={preset.height} min="256" max="4096" step="2" required /></div>
          <div class="field"><label for="fps-{preset.id}">FPS</label>
            <select id="fps-{preset.id}" name="fps">
              {#each [12, 15, 24, 25, 30, 48, 50, 60] as fps}<option value={fps} selected={fps === preset.fps}>{fps}</option>{/each}
            </select>
          </div>
          <button class="btn ghost sm">Simpan</button>
        </div>
      </form>
    {/each}
  </div>
</div>


    {:else if section === 'studio'}
<!-- ───────────── studio ───────────── -->
<div>
  <div class="section-head"><h2>Default studio</h2></div>
  <form method="POST" action="?/saveStudio" class="card">
    <div class="form-grid">
      <div class="field">
        <label class="check">
          <input type="checkbox" name="review_mode" checked={data.settings.review_mode !== false} />
          <span>Mode review default <span class="hint">berhenti di storyboard sebelum render</span></span>
        </label>
      </div>
      <div class="field">
        <label for="concurrency">Konkurensi worker</label>
        <input id="concurrency" name="concurrency" type="number" min="1" max="4" value={data.settings.concurrency} />
        <span class="hint">Satu proses worker direkomendasikan untuk mesin lokal.</span>
      </div>
      <div class="field">
        <label for="render_workers">Render workers (Chrome)</label>
        <input id="render_workers" name="render_workers" type="number" min="1" max="12" value={data.settings.render_workers} />
        <span class="hint">Worker paralel di dalam render; 3 default, 6 maksimum untuk satu render.</span>
      </div>
      <div class="field">
        <label for="music_volume_db">Volume musik (dB)</label>
        <input id="music_volume_db" name="music_volume_db" type="number" min="-40" max="0" value={data.settings.music_volume_db} />
      </div>
      <div class="field">
        <label for="default_preset_id">Preset default</label>
        <select id="default_preset_id" name="default_preset_id">
          {#each data.presets as preset}<option value={preset.id} selected={preset.id === data.settings.default_preset_id}>{preset.name}</option>{/each}
        </select>
      </div>
      <div class="field">
        <label for="default_language">Bahasa default</label>
        <input id="default_language" name="default_language" value={data.settings.default_language} />
      </div>
      <div class="field">
        <label for="subagents">Subagent paralel</label>
        <input id="subagents" name="subagents" type="number" min="1" max="8" value={data.settings.subagents} />
        <span class="hint">Planner menyusun rencana, lalu tiap subagent menggambar satu adegan. Turunkan bila provider agent sering membalas 429.</span>
      </div>
      <div class="field">
        <label for="captions_mode">Caption</label>
        <select id="captions_mode" name="captions_mode">
          <option value="burn" selected={data.settings.captions_mode !== 'off'}>Tempel di film (dari timeline narasi)</option>
          <option value="off" selected={data.settings.captions_mode === 'off'}>Tanpa caption</option>
        </select>
        <span class="hint">Angka + satuan ditebalkan dan diperbesar otomatis. Aman-area platform dijaga.</span>
      </div>

      <div class="field">
        <label for="music_mode">Musik latar</label>
        <select id="music_mode" name="music_mode">
          <option value="auto" selected={data.settings.music_mode !== 'off'}>Otomatis (ElevenLabs Music, instrumental)</option>
          <option value="off" selected={data.settings.music_mode === 'off'}>Hanya musik yang diunggah</option>
        </select>
        <span class="hint">Musik dibuat sepanjang durasi final dan dipadukan di bawah narasi dengan fade-out. Butuh provider ElevenLabs pada route TTS.</span>
      </div>
      <div class="field">
        <label for="default_tts_voice">Suara TTS default</label>
        <input id="default_tts_voice" name="default_tts_voice" value={data.settings.default_tts_voice ?? ''} placeholder="alloy" />
      </div>
    </div>
    <p style="margin-top:12px"><button class="btn">Simpan pengaturan</button></p>
  </form>
</div>


    {:else if section === 'runtime'}
<!-- ───────────── runtime ───────────── -->
<div>
  <div class="section-head"><h2>Runtime</h2><span class="mute small">diperiksa saat startup dan sebelum setiap job</span></div>
  <div class="preflight">
    {#each data.check.checks as check}
      <div class="preflight-row">
        <span>{#if check.ok}<Icon name="checkmark--filled" size={16} />{:else}<Icon name="warning--filled" size={16} />{/if}</span>
        <div><b>{check.label}</b><div class="detail">{check.detail}</div></div>
        <span class="tag {check.ok ? 'green' : 'red'}">{check.ok ? 'siap' : 'kurang'}</span>
      </div>
    {/each}
  </div>
  <div class="card" style="margin-top:12px">
    <table class="kv">
    <tbody>
      <tr><th>Library</th><td class="mono">{data.library.path}</td></tr>
      <tr><th>Commit</th><td class="mono">{data.library.commit ?? '—'}</td></tr>
      <tr><th>Node / Python</th><td class="mute small">Bundle memakai Node untuk halaman dan Python untuk audio. Versi dipin di bundle, bukan di aplikasi.</td></tr>
    </tbody>
    </table>
  </div>
  </div>
    {#if !data.check.ok}
      <p class="mute small" style="margin-top:10px">
        Perbaiki lewat <code>sh scripts/setup.sh</code> dan <code>sh scripts/setup.sh deps</code>, lalu muat ulang halaman ini.
      </p>
    {/if}




    {:else if section === 'storage'}
<!-- ───────────── storage ───────────── -->
<div>
  <div class="section-head"><h2>Penyimpanan</h2></div>
  <div class="form-grid">
    <div class="card">
      <table class="kv">
      <tbody>
        <tr><th>Data</th><td class="mono small">{data.storage.dataDir}</td></tr>
        <tr><th>Database</th><td class="mono small">{data.storage.dbPath} · {bytes(data.storage.dbBytes)}</td></tr>
        <tr><th>Total data</th><td>{bytes(data.storage.dataBytes)}</td></tr>
        <tr><th>Job workspace</th><td>{bytes(data.storage.jobsBytes)} · {data.storage.workspaces} job</td></tr>
        <tr><th>Video final</th><td>{bytes(data.storage.videosBytes)}</td></tr>
        <tr><th>Snapshot style</th><td>{bytes(data.storage.stylesBytes)}</td></tr>
      </tbody>
      </table>
    </div>
    <div class="card">
      <h3 style="margin-bottom:6px">Bersihkan folder kerja</h3>
      <p class="mute small">
        Menghapus folder kerja job yang sudah selesai, gagal, atau dibatalkan: still pratinjau, halaman film, dan audio per baris.
        Database, video final, dan style snapshot tidak disentuh.
      </p>
      <p class="mute small">{data.storage.finished} job selesai di antaranya.</p>
      <form method="POST" action="?/cleanupJobs"><button class="btn ghost sm"><Icon name="trash-can" /> Bersihkan folder kerja lama</button></form>
      <hr class="divider" />
      <h3 style="margin-bottom:6px">Backup database</h3>
      <p class="mute small">
        Salinan konsisten dari SQLite (VACUUM INTO) ke <span class="mono">data/backups/</span>. Migrasi juga membuat backup
        otomatis sebelum mengubah skema. Media (MP4, snapshot style) tetap di folder <span class="mono">data/</span>.
      </p>
      <form method="POST" action="?/backupDb"><button class="btn ghost sm"><Icon name="download" /> Backup sekarang</button></form>
      {#if data.backups.length}
        <ul class="list-clean" style="margin-top:8px">
          {#each data.backups as backup}
            <li><span class="mono small">{backup.name}</span><span class="mute small">{Math.round(backup.bytes / 1024)} KB</span></li>
          {/each}
        </ul>
      {/if}
      <p class="mute small" style="margin:10px 0 0">
        Kunci enkripsi ada di <span class="mono">{data.storage.dataDir}/secret.key</span> — salin bersama database, tanpa itu kredensial tidak bisa dibuka.
      </p>
    </div>
  </div>
</div>

    {/if}
