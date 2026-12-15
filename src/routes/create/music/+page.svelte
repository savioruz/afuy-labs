<script lang="ts">
  import { untrack } from 'svelte';
  import Icon from '#lib/components/Icon.svelte';
  import PhotoInput from '#lib/components/PhotoInput.svelte';
  import { useT } from '#lib/i18n/context.ts';
  import type { MessageKey } from '#lib/i18n/index.ts';

  type FormValues = {
    song?: string;
    artist?: string;
    topic?: string;
    mood?: string;
    duration?: string;
    styleId?: string;
    presetId?: string;
    nicheId?: string;
    syncBeats?: boolean;
    watermark?: boolean;
    reviewMode?: boolean;
    photoSource?: string;
    photos?: { id: string; url: string; caption: string }[];
  };
  const MOODS = ['sad', 'energetic', 'calm', 'tense', 'cheerful', 'romantic'] as const;

  let { data, form } = $props();
  const t = useT();
  const v: FormValues = $derived(form?.values ?? {});

  // Seeded once from the server payload; later edits stay local until submit.
  let songText = $state(untrack(() => v.song ?? data.prefill.song));
  let artistText = $state(untrack(() => v.artist ?? data.prefill.artist));
  let topicText = $state(untrack(() => v.topic ?? ''));
  let moodText = $state(untrack(() => v.mood ?? ''));
  let durationText = $state(untrack(() => v.duration ?? data.prefill.duration ?? ''));
  let durationTouched = $state(false);
  let styleIdText = $state(untrack(() => String(v.styleId ?? data.styles[0]?.id ?? '')));
  let nicheIdText = $state(untrack(() => String(v.nicheId ?? data.prefill.channelId ?? '')));
  let presetIdText = $state(untrack(() => String(v.presetId ?? presetForChannel(nicheIdText, String(data.defaults.default_preset_id)))));
  let syncBeats = $state(untrack(() => v.syncBeats ?? true));
  let hasFile = $state(false);
  let songSeconds = $state<number | null>(null);
  const channel = $derived(data.niches.find((niche) => String(niche.id) === nicheIdText) ?? null);

  /** A channel publishes on its platforms: keep the chosen preset when it is one of them, else take the first. */
  function presetForChannel(nicheId: string, current: string): string {
    const ids = (data.niches.find((niche) => String(niche.id) === nicheId)?.platform_ids ?? []).filter((id) => data.presets.some((p) => p.id === id));
    return !ids.length || ids.includes(Number(current)) ? current : String(ids[0]);
  }

  /** Duration comes from the song file when the user has not typed one; capped by the studio setting. */
  function onSongFile(event: Event) {
    const file = (event.currentTarget as HTMLInputElement).files?.[0] ?? null;
    hasFile = Boolean(file);
    songSeconds = null;
    if (!file) return;
    const url = URL.createObjectURL(file);
    const audio = new Audio();
    audio.preload = 'metadata';
    audio.onloadedmetadata = () => {
      if (Number.isFinite(audio.duration)) {
        songSeconds = audio.duration;
        if (!durationTouched) durationText = String(Math.min(Math.ceil(audio.duration), data.defaults.music_max_duration));
      }
      URL.revokeObjectURL(url);
    };
    audio.onerror = () => URL.revokeObjectURL(url);
    audio.src = url;
  }
</script>

<svelte:head><title>{t('createMusic.pageTitle')}</title></svelte:head>

<div class="breadcrumb"><a href="/videos">{t('nav.create')}</a><span class="crumb-sep">/</span><span>{t('nav.create.music')}</span></div>
<div class="page-head">
  <div class="titles">
    <h1>{t('createMusic.title')}</h1>
    <p class="sub">{t('createMusic.sub')}</p>
  </div>
</div>

{#if data.styles.length === 0}
  <div class="banner warn"><Icon name="warning--filled" /><div class="banner-body">{t('videoNew.noStyles')} <a href="/styles">{t('videoNew.syncLibrary')}</a></div></div>
{/if}

<form method="POST" enctype="multipart/form-data" class="card">
  <input type="hidden" name="sourceLink" value={data.prefill.link} />
  <div class="form-grid">
    <div class="field">
      <label for="song">{t('createMusic.song')}</label>
      <input id="song" name="song" type="text" required maxlength="120" bind:value={songText} placeholder={t('createMusic.songPlaceholder')} />
    </div>
    <div class="field">
      <label for="artist">{t('createMusic.artist')}</label>
      <input id="artist" name="artist" type="text" required maxlength="120" bind:value={artistText} placeholder={t('createMusic.artistPlaceholder')} />
    </div>

    <div class="field full">
      <label for="music">{t('createMusic.file')}</label>
      <input id="music" name="music" type="file" accept=".mp3,.wav,.m4a,.flac,.ogg,audio/*" onchange={onSongFile} aria-describedby="music-hint" />
      <span class="hint" id="music-hint">
        {t('createMusic.fileHint')}
        {#if songSeconds} · {t('createMusic.detected', { seconds: songSeconds.toFixed(1) })}{/if}
      </span>
    </div>

    <div class="field">
      <label for="duration">{t('createMusic.duration')}</label>
      <input id="duration" name="duration" type="number" min="3" max="600" step="1" bind:value={durationText} oninput={() => (durationTouched = true)} />
      <span class="hint">{t('createMusic.durationHint', { max: data.defaults.music_max_duration })}</span>
    </div>
    <div class="field">
      <label for="mood">{t('createMusic.mood')}</label>
      <select id="mood" name="mood" bind:value={moodText}>
        <option value="">{t('createMusic.moodAuto')}</option>
        {#each MOODS as mood}<option value={mood}>{t(`createMusic.mood.${mood}` as MessageKey)}</option>{/each}
      </select>
      <span class="hint">{t('createMusic.moodHint')}</span>
    </div>

    <div class="field full">
      <label class="check">
        <input type="checkbox" name="syncBeats" bind:checked={syncBeats} disabled={!hasFile} />
        <span>{t('createMusic.sync')}
          <span class="hint">{hasFile ? t('createMusic.syncHint') : t('createMusic.syncLocked')}</span>
        </span>
      </label>
    </div>

    <div class="field full">
      <label for="topic">{t('createMusic.topic')}</label>
      <textarea id="topic" name="topic" style="min-height:110px" bind:value={topicText} placeholder={t('createMusic.topicPlaceholder')}></textarea>
      <span class="hint">{t('createMusic.topicHint')}</span>
    </div>

    <div class="field">
      <label for="styleId">{t('videoNew.style')}</label>
      <select id="styleId" name="styleId" required bind:value={styleIdText}>
        {#each data.styles as style}
          <option value={String(style.id)}>{style.name}{style.category ? ` · ${style.category}` : ''}{style.requires_image_gen ? ' ✦' : ''}</option>
        {/each}
      </select>
    </div>
    <div class="field">
      <label for="nicheId">{t('videoNew.niche')}</label>
      <select id="nicheId" name="nicheId" bind:value={nicheIdText} onchange={() => (presetIdText = presetForChannel(nicheIdText, presetIdText))}>
        <option value="">{t('videoNew.nicheAuto')}</option>
        {#each data.niches as niche}
          <option value={String(niche.id)}>{niche.name}{niche.handle ? ` · ${niche.handle}` : ''}</option>
        {/each}
      </select>
      {#if channel?.description}<span class="hint">{channel.description}</span>{/if}
    </div>
    <div class="field">
      <label for="presetId">{t('videoNew.preset')}</label>
      <select id="presetId" name="presetId" required bind:value={presetIdText}>
        {#each data.presets as p}
          <option value={String(p.id)}>{p.name} · {p.width}×{p.height} · {p.fps} fps</option>
        {/each}
      </select>
    </div>

    <PhotoInput initialSource={v.photoSource} initialPhotos={v.photos} />

    <div class="field full">
      <label class="check">
        <input type="checkbox" name="watermark" checked={v.watermark ?? true} disabled={!nicheIdText} />
        <span>{t('videoNew.watermark')}
          <span class="hint">{nicheIdText ? t('videoNew.watermarkHint') : t('videoNew.watermarkNoChannel')}</span>
        </span>
      </label>
    </div>
    <div class="field full">
      <label class="check">
        <input type="checkbox" name="reviewMode" checked={v.reviewMode ?? data.defaults.review_mode} />
        <span>{t('videoNew.review')}
          <span class="hint">{t('videoNew.reviewHint')}</span>
        </span>
      </label>
    </div>
  </div>

  {#if form?.error}<p class="error-note" style="margin-top:12px">{form.error}</p>{/if}

  <div class="btn-row" style="margin-top:16px">
    <button class="btn" type="submit"><Icon name="play--filled" /> {t('createMusic.submit')}</button>
    <a class="btn ghost" href="/videos">{t('common.cancel')}</a>
    <span class="mute small">{t('createMusic.footer')}</span>
  </div>
</form>
