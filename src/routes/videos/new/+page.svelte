<script lang="ts">
  import { untrack } from 'svelte';
  import Icon from '#lib/components/Icon.svelte';
  import { fmtDate } from '#lib/format.js';
  type FormValues = {
    title?: string;
    brief?: string;
    styleId?: string;
    presetId?: string;
    duration?: string;
    language?: string;
    voice?: string;
    reviewMode?: boolean;
    nicheId?: string;
    newNiche?: string;
  };

  let { data, form } = $props();
  const v: FormValues = $derived(form?.values ?? {});
  const preset = $derived(data.presets.find((p) => String(p.id) === String(v.presetId ?? data.defaults.default_preset_id)));

  // Seeded once from the server payload; later edits stay local until submit.
  let titleText = $state(untrack(() => v.title ?? data.prefill?.topic ?? ''));
  let briefText = $state(untrack(() => v.brief ?? data.prefill?.brief ?? ''));
  let styleIdText = $state(untrack(() => String(v.styleId ?? data.styles[0]?.id ?? '')));
  let durationText = $state(untrack(() => String(v.duration ?? 30)));
  let languageText = $state(untrack(() => v.language ?? data.defaults.default_language ?? 'id'));
  let voiceText = $state(untrack(() => v.voice ?? data.defaults.default_tts_voice ?? ''));
  let presetIdText = $state(untrack(() => String(v.presetId ?? data.defaults.default_preset_id)));
  let nicheIdText = $state(untrack(() => String(data.prefill?.nicheId ?? v.nicheId ?? '')));
  let topicText = $state('');
  let aiBusy = $state(false);
  let aiError = $state<string | null>(null);
  let aiSuggestion = $state<string | null>(null);
  let aiMeta = $state<string | null>(null);
  let autoBusy = $state(false);
  let autoError = $state<string | null>(null);
  let autoResult = $state<{ reason: string | null; styleName: string | null; voice: string | null; voiceLabel: string | null; nicheName: string | null; newNiche: string | null } | null>(null);
  let newNicheText = $state('');

  // Topic-only path: the agent picks title, style, brief, duration, language and voice.
  async function fillFromTopic() {
    autoBusy = true;
    autoError = null;
    autoResult = null;
    try {
      const res = await fetch('/videos/new/suggest', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ mode: 'auto', topic: topicText, presetId: presetIdText })
      });
      const payload = await res.json();
      if (!res.ok) throw new Error(payload.error ?? 'Gagal mengisi otomatis.');
      titleText = payload.title;
      briefText = payload.brief;
      styleIdText = String(payload.styleId);
      durationText = String(payload.duration);
      languageText = payload.language;
      if (payload.voice) voiceText = payload.voice;
      nicheIdText = payload.nicheId ? String(payload.nicheId) : '';
      newNicheText = payload.newNiche ?? '';
      aiMeta = `${payload.provider} · ${payload.model} · ${payload.tokensIn}/${payload.tokensOut} token`;
      autoResult = {
        reason: payload.reason,
        styleName: payload.styleName,
        voice: payload.voice,
        voiceLabel: payload.voiceLabel ?? null,
        nicheName: payload.nicheName ?? null,
        newNiche: payload.newNiche ?? null
      };
    } catch (e) {
      autoError = e instanceof Error ? e.message : 'Gagal mengisi otomatis.';
    } finally {
      autoBusy = false;
    }
  }

  async function suggest() {
    aiBusy = true;
    aiError = null;
    aiSuggestion = null;
    try {
      const res = await fetch('/videos/new/suggest', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          title: titleText,
          brief: briefText,
          styleId: styleIdText,
          presetId: presetIdText,
          duration: durationText,
          language: languageText
        })
      });
      const payload = await res.json();
      if (!res.ok) throw new Error(payload.error ?? 'Gagal menyusun rekomendasi.');
      aiMeta = `${payload.provider} · ${payload.model} · ${payload.tokensIn}/${payload.tokensOut} token`;
      if (!briefText.trim()) briefText = payload.brief;
      else aiSuggestion = payload.brief;
    } catch (e) {
      aiError = e instanceof Error ? e.message : 'Gagal menyusun rekomendasi.';
    } finally {
      aiBusy = false;
    }
  }
</script>

<svelte:head><title>Buat shorts · Afuy Webkit</title></svelte:head>

<div class="breadcrumb"><a href="/videos">Video</a><span class="crumb-sep">/</span><span>Baru</span></div>
<div class="page-head">
  <div class="titles">
    <h1>Buat shorts</h1>
    <p class="sub">Pilih style dan preset platform, tulis brief. Agent menulis halaman film, TTS mengisi narasi, renderer menggabungkan MP4.</p>
  </div>
</div>

{#if data.styles.length === 0}
  <div class="banner warn">
    <Icon name="warning--filled" />
    <div class="banner-body">Belum ada style dengan versi aktif. <a href="/styles">Sinkronkan library</a> dulu.</div>
  </div>
{/if}

<form method="POST" enctype="multipart/form-data" class="card">
  {#if data.prefill?.topicId}
    <input type="hidden" name="topicId" value={data.prefill.topicId} />
  {/if}
  {#if data.prefill?.nicheId}
    <input type="hidden" name="nicheId" value={data.prefill.nicheId} />
  {/if}
  {#if data.prefill?.topicId}
    <div class="banner" style="margin-bottom:16px">
      <Icon name="information" />
      <div class="banner-body">Dibuat dari topik niche #{data.prefill.topicId}. Topik itu ditandai “sudah dipakai” setelah video dibuat.</div>
    </div>
  {/if}
  <div class="field full" style="margin-bottom:16px">
    <div class="field-head">
      <label for="topic">Topik</label>
      <button class="btn ghost xs" type="button" onclick={fillFromTopic} disabled={autoBusy}>
        <Icon name="magic-wand" size={16} /> {autoBusy ? 'Menyusun…' : 'Isi otomatis dari topik'}
      </button>
    </div>
    <input id="topic" name="topic" type="text" bind:value={topicText}
      placeholder="mis. erupsi Merapi 2010, cara kerja teleskop James Webb, sejarah becak Jakarta" />
    <span class="hint">Cukup satu topik: agent memilih style, menulis judul dan brief, lalu menentukan durasi, bahasa, dan suara.</span>
    {#if autoError}
      <p class="error-note" role="alert" style="margin:0">{autoError}</p>
    {:else if autoResult}
      <div class="ai-suggest" role="status">
        <p style="margin:0 0 4px"><b>{autoResult.styleName}</b> dipilih · niche <b>{autoResult.nicheName ?? '—'}</b> · durasi {durationText} s · bahasa {languageText} · suara {autoResult.voiceLabel ?? 'default provider'}</p>
        {#if autoResult.reason}<p class="mute small" style="margin:0">{autoResult.reason}</p>{/if}
      </div>
    {/if}
  </div>

  <div class="form-grid">
    <div class="field full">
      <label for="title">Judul</label>
      <input id="title" name="title" type="text" required minlength="3" maxlength="120" bind:value={titleText} placeholder="mis. Erupsi Merapi 2010" />
    </div>
    <div class="field full">
      <div class="field-head">
        <label for="brief">Brief</label>
        <button class="btn ghost xs" type="button" onclick={suggest} disabled={aiBusy}>
          <Icon name="idea" size={16} /> {aiBusy ? 'Menyusun…' : 'Rekomendasi AI'}
        </button>
      </div>
      <textarea id="brief" name="brief" required minlength="10" style="min-height:140px" bind:value={briefText}
        placeholder="Apa yang harus diceritakan, sudut pandang, fakta yang wajib muncul, nada."></textarea>
      <span class="hint">Agent memakai brief ini apa adanya; style mengatur bentuk, bukan cerita.</span>
      {#if aiError}
        <p class="error-note" role="alert" style="margin:0">{aiError}</p>
      {:else if aiMeta}
        <span class="hint" aria-live="polite">{aiMeta}</span>
      {/if}
      {#if aiSuggestion}
        <div class="ai-suggest" role="status">
          <p style="margin:0 0 8px">{aiSuggestion}</p>
          <div class="btn-row">
            <button class="btn sm" type="button" onclick={() => { briefText = aiSuggestion ?? ''; aiSuggestion = null; }}>Pakai saran</button>
            <button class="btn ghost sm" type="button" onclick={() => { aiSuggestion = null; }}>Abaikan</button>
          </div>
        </div>
      {/if}
    </div>

    <div class="field">
      <label for="styleId">Style</label>
      <select id="styleId" name="styleId" required bind:value={styleIdText}>
        {#each data.styles as style}
          <option value={String(style.id)}>
            {style.name}{style.category ? ` · ${style.category}` : ''}{style.requires_image_gen ? ' ✦' : ''}
          </option>
        {/each}
      </select>
    </div>
    <div class="field">
      <label for="nicheId">Niche</label>
      <select id="nicheId" name="nicheId" bind:value={nicheIdText}>
        <option value="">— biar agent menentukan —</option>
        {#each data.niches as niche}
          <option value={String(niche.id)}>{niche.name}</option>
        {/each}
      </select>
      {#if newNicheText && !nicheIdText}
        <input type="hidden" name="newNiche" value={newNicheText} />
        <span class="hint">Agent menyarankan niche baru: <b>{newNicheText}</b> — dibuat saat video disimpan.</span>
      {:else}
        <span class="hint">{nicheIdText ? 'Niche dipakai untuk mengelompokkan video ini.' : 'Kosongkan untuk membiarkan agent memilih, atau biarkan tanpa niche.'}</span>
      {/if}
    </div>

    <div class="field">
      <label for="presetId">Preset platform</label>
      <select id="presetId" name="presetId" required bind:value={presetIdText}>
        {#each data.presets as p}
          <option value={String(p.id)}>
            {p.name} · {p.width}×{p.height} · {p.fps} fps
          </option>
        {/each}
      </select>
    </div>

    <div class="field">
      <label for="duration">Durasi target (detik)</label>
      <input id="duration" name="duration" type="number" min="5" max="600" step="1" bind:value={durationText} required />
      <span class="hint">Petunjuk, bukan batas: durasi final mengikuti narasi + ekor musik, bisa sedikit lebih panjang atau pendek.</span>
    </div>
    <div class="field">
      <label for="language">Bahasa narasi</label>
      <input id="language" name="language" type="text" bind:value={languageText} placeholder="id, en, zh…" />
      <span class="hint">Kode bahasa; agent menulis narasi dan teks layar dalam bahasa ini.</span>
    </div>

    <div class="field">
      <label for="voice">Suara TTS</label>
      <input id="voice" name="voice" type="text" bind:value={voiceText} placeholder="alloy / voice id provider" />
      <span class="hint">Kosongkan untuk memakai default provider TTS.</span>
    </div>
    <div class="field">
      <label for="music">Musik latar (opsional)</label>
      <input id="music" name="music" type="file" accept=".mp3,.wav,.m4a,.flac,.ogg,audio/*" />
      <span class="hint">Kosongkan untuk musik otomatis dari ElevenLabs (instrumental, sepanjang durasi). Maks 25 MB bila mengunggah.</span>
    </div>

    <div class="field full">
      <label class="check">
        <input type="checkbox" name="reviewMode" checked={v.reviewMode ?? data.defaults.review_mode} />
        <span>Mode review: berhenti di storyboard untuk disetujui sebelum render
          <span class="hint">Matikan untuk produksi otomatis penuh. Default mengikuti Pengaturan.</span>
        </span>
      </label>
    </div>
  </div>

  {#if form?.error}<p class="error-note" style="margin-top:12px">{form.error}</p>{/if}

  <div class="btn-row" style="margin-top:16px">
    <button class="btn" type="submit"><Icon name="play--filled" /> Mulai produksi</button>
    <a class="btn ghost" href="/videos">Batal</a>
    <span class="mute small">Job masuk antrean worker; halaman video menampilkan progres.</span>
  </div>
</form>
