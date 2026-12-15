<script lang="ts">
  import { untrack } from 'svelte';
  import Icon from '#lib/components/Icon.svelte';
  import { useT } from '#lib/i18n/context.ts';
  type FormValues = {
    title?: string;
    brief?: string;
    styleId?: string;
    presetId?: string;
    duration?: string;
    language?: string;
    voice?: string;
    reviewMode?: boolean;
    watermark?: boolean;
    nicheId?: string;
    photoSource?: string;
    photos?: { id: string; url: string; caption: string }[];
  };
  type PhotoRow = { id: number; url: string; caption: string };
  const PHOTO_MAX = 6;

  let { data, form } = $props();
  const t = useT();
  const v: FormValues = $derived(form?.values ?? {});
  const preset = $derived(data.presets.find((p) => String(p.id) === String(v.presetId ?? data.defaults.default_preset_id)));

  // Seeded once from the server payload; later edits stay local until submit.
  let titleText = $state(untrack(() => v.title ?? data.prefill?.topic ?? ''));
  let briefText = $state(untrack(() => v.brief ?? data.prefill?.brief ?? ''));
  let styleIdText = $state(untrack(() => String(v.styleId ?? data.styles[0]?.id ?? '')));
  let durationText = $state(untrack(() => String(v.duration ?? (Number(data.prefill?.duration) || 30))));
  let languageText = $state(untrack(() => v.language ?? data.defaults.default_language ?? 'id'));
  let voiceText = $state(untrack(() => v.voice ?? data.defaults.default_tts_voice ?? ''));
  let nicheIdText = $state(untrack(() => String(v.nicheId ?? (data.prefill?.nicheId || ''))));
  let presetIdText = $state(untrack(() => String(v.presetId ?? presetForChannel(nicheIdText, String(data.defaults.default_preset_id)))));
  let topicText = $state('');
  let aiBusy = $state(false);
  let aiError = $state<string | null>(null);
  let aiSuggestion = $state<string | null>(null);
  let aiMeta = $state<string | null>(null);
  let autoBusy = $state(false);
  let autoError = $state<string | null>(null);
  let autoResult = $state<{ reason: string | null; styleName: string | null; voice: string | null; voiceLabel: string | null; nicheName: string | null; newNiche: string | null } | null>(null);
  let newNicheText = $state('');
  // Photo rows: names carry the row id (photoFile_3, photoUrl_3, photoCaption_3), so a removed row never shifts another.
  let nextPhotoId = untrack(() => (v.photos?.length ? Math.max(...v.photos.map((photo) => Number(photo.id) + 1)) : 1));
  let photoRows = $state<PhotoRow[]>(untrack(() => (v.photos?.length ? v.photos.map((photo) => ({ id: Number(photo.id), url: photo.url, caption: photo.caption })) : [{ id: 0, url: '', caption: '' }])));
  let photoSource = $state(untrack(() => (v.photoSource === 'user' ? 'user' : 'web')));
  function addPhotoRow() {
    if (photoRows.length < PHOTO_MAX) photoRows.push({ id: nextPhotoId++, url: '', caption: '' });
  }
  function removePhotoRow(id: number) {
    if (photoRows.length > 1) photoRows = photoRows.filter((row) => row.id !== id);
    else photoRows[0] = { id: photoRows[0].id, url: '', caption: '' };
  }
  const channel = $derived(data.niches.find((niche) => String(niche.id) === nicheIdText) ?? null);

  /** A channel publishes on its platforms: keep the chosen preset when it is one of them, else take the first. */
  function presetForChannel(nicheId: string, current: string): string {
    const ids = (data.niches.find((niche) => String(niche.id) === nicheId)?.platform_ids ?? []).filter((id) => data.presets.some((p) => p.id === id));
    return !ids.length || ids.includes(Number(current)) ? current : String(ids[0]);
  }

  // Topic-only path: the agent picks title, style, brief, duration, language and voice.
  async function fillFromTopic() {
    autoBusy = true;
    autoError = null;
    autoResult = null;
    try {
      const res = await fetch('/create/suggest', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ mode: 'auto', topic: topicText, presetId: presetIdText })
      });
      const payload = await res.json();
      if (!res.ok) throw new Error(payload.error ?? t('errors.assist.autoFill'));
      titleText = payload.title;
      briefText = payload.brief;
      styleIdText = String(payload.styleId);
      durationText = String(payload.duration);
      languageText = payload.language;
      if (payload.voice) voiceText = payload.voice;
      nicheIdText = payload.nicheId ? String(payload.nicheId) : '';
      newNicheText = payload.newNiche ?? '';
      presetIdText = presetForChannel(nicheIdText, presetIdText);
      aiMeta = `${payload.provider} · ${payload.model} · ${payload.tokensIn}/${payload.tokensOut} ${t('common.token')}`;
      autoResult = {
        reason: payload.reason,
        styleName: payload.styleName,
        voice: payload.voice,
        voiceLabel: payload.voiceLabel ?? null,
        nicheName: payload.nicheName ?? null,
        newNiche: payload.newNiche ?? null
      };
    } catch (e) {
      autoError = e instanceof Error ? e.message : t('errors.assist.autoFill');
    } finally {
      autoBusy = false;
    }
  }

  async function suggest() {
    aiBusy = true;
    aiError = null;
    aiSuggestion = null;
    try {
      const res = await fetch('/create/suggest', {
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
      if (!res.ok) throw new Error(payload.error ?? t('errors.assist.suggest'));
      aiMeta = `${payload.provider} · ${payload.model} · ${payload.tokensIn}/${payload.tokensOut} ${t('common.token')}`;
      if (!briefText.trim()) briefText = payload.brief;
      else aiSuggestion = payload.brief;
    } catch (e) {
      aiError = e instanceof Error ? e.message : t('errors.assist.suggest');
    } finally {
      aiBusy = false;
    }
  }
</script>

<svelte:head><title>{t('videoNew.pageTitle')}</title></svelte:head>

<div class="breadcrumb"><a href="/videos">{t('nav.videos')}</a><span class="crumb-sep">/</span><span>{t('videoNew.breadcrumb')}</span></div>
<div class="page-head">
  <div class="titles">
    <h1>{t('videoNew.title')}</h1>
    <p class="sub">{t('videoNew.sub')}</p>
  </div>
</div>

{#if data.styles.length === 0}
  <div class="banner warn">
    <Icon name="warning--filled" />
    <div class="banner-body">{t('videoNew.noStyles')} <a href="/styles">{t('videoNew.syncLibrary')}</a></div>
  </div>
{/if}

<form method="POST" enctype="multipart/form-data" class="card">
  {#if data.prefill?.topicId}
    <input type="hidden" name="topicId" value={data.prefill.topicId} />
  {/if}
  {#if data.prefill?.topicId}
    <div class="banner" style="margin-bottom:16px">
      <Icon name="information" />
      <div class="banner-body">{t('videoNew.fromTopic', { id: data.prefill.topicId })}</div>
    </div>
  {/if}
  <div class="field full" style="margin-bottom:16px">
    <div class="field-head">
      <label for="topic">{t('videoNew.topic')}</label>
      <button class="btn ghost xs" type="button" onclick={fillFromTopic} disabled={autoBusy}>
        <Icon name="magic-wand" size={16} /> {autoBusy ? t('videoNew.busy') : t('videoNew.autoFill')}
      </button>
    </div>
    <input id="topic" name="topic" type="text" bind:value={topicText}
      placeholder={t('videoNew.topicPlaceholder')} />
    <span class="hint">{t('videoNew.topicHint')}</span>
    {#if autoError}
      <p class="error-note" role="alert" style="margin:0">{autoError}</p>
    {:else if autoResult}
      <div class="ai-suggest" role="status">
        <p style="margin:0 0 4px">{t('videoNew.autoResult', { style: autoResult.styleName ?? '—', niche: autoResult.nicheName ?? '—', duration: durationText, language: languageText, voice: autoResult.voiceLabel ?? t('video.meta.voiceDefault') })}</p>
        {#if autoResult.reason}<p class="mute small" style="margin:0">{autoResult.reason}</p>{/if}
      </div>
    {/if}
  </div>

  <div class="form-grid">
    <div class="field full">
      <label for="title">{t('videoNew.titleLabel')}</label>
      <input id="title" name="title" type="text" required minlength="3" maxlength="120" bind:value={titleText} placeholder={t('videoNew.titlePlaceholder')} />
    </div>
    <div class="field full">
      <div class="field-head">
        <label for="brief">{t('videoNew.briefLabel')}</label>
        <button class="btn ghost xs" type="button" onclick={suggest} disabled={aiBusy}>
          <Icon name="idea" size={16} /> {aiBusy ? t('videoNew.busy') : t('videoNew.suggestAI')}
        </button>
      </div>
      <textarea id="brief" name="brief" required minlength="10" style="min-height:140px" bind:value={briefText}
        placeholder={t('videoNew.briefPlaceholder')}></textarea>
      <span class="hint">{t('videoNew.briefHint')}</span>
      {#if aiError}
        <p class="error-note" role="alert" style="margin:0">{aiError}</p>
      {:else if aiMeta}
        <span class="hint" aria-live="polite">{aiMeta}</span>
      {/if}
      {#if aiSuggestion}
        <div class="ai-suggest" role="status">
          <p style="margin:0 0 8px">{aiSuggestion}</p>
          <div class="btn-row">
            <button class="btn sm" type="button" onclick={() => { briefText = aiSuggestion ?? ''; aiSuggestion = null; }}>{t('videoNew.useSuggestion')}</button>
            <button class="btn ghost sm" type="button" onclick={() => { aiSuggestion = null; }}>{t('videoNew.ignore')}</button>
          </div>
        </div>
      {/if}
    </div>

    <div class="field">
      <label for="styleId">{t('videoNew.style')}</label>
      <select id="styleId" name="styleId" required bind:value={styleIdText}>
        {#each data.styles as style}
          <option value={String(style.id)}>
            {style.name}{style.category ? ` · ${style.category}` : ''}{style.requires_image_gen ? ' ✦' : ''}
          </option>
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
      {#if channel?.description}
        <span class="hint">{channel.description}</span>
      {:else if newNicheText && !nicheIdText}
        <span class="hint">{t('videoNew.newNicheHint', { name: newNicheText })} <a href="/niches">{t('videoNew.openChannels')}</a></span>
      {:else}
        <span class="hint">{t('videoNew.nicheEmptyHint')}</span>
      {/if}
    </div>

    <div class="field">
      <label for="presetId">{t('videoNew.preset')}</label>
      <select id="presetId" name="presetId" required bind:value={presetIdText}>
        {#each data.presets as p}
          <option value={String(p.id)}>
            {p.name} · {p.width}×{p.height} · {p.fps} fps
          </option>
        {/each}
      </select>
    </div>

    <div class="field">
      <label for="duration">{t('videoNew.duration')}</label>
      <input id="duration" name="duration" type="number" min="5" max="600" step="1" bind:value={durationText} required />
      <span class="hint">{t('videoNew.durationHint')}</span>
    </div>
    <div class="field">
      <label for="language">{t('videoNew.language')}</label>
      <input id="language" name="language" type="text" bind:value={languageText} placeholder="id, en, zh…" />
      <span class="hint">{t('videoNew.languageHint')}</span>
    </div>

    <div class="field">
      <label for="voice">{t('videoNew.voice')}</label>
      <input id="voice" name="voice" type="text" bind:value={voiceText} placeholder={t('videoNew.voicePlaceholder')} />
      <span class="hint">{t('videoNew.voiceHint')}</span>
    </div>
    <div class="field">
      <label for="music">{t('videoNew.music')}</label>
      <input id="music" name="music" type="file" accept=".mp3,.wav,.m4a,.flac,.ogg,audio/*" />
      <span class="hint">{t('videoNew.musicHint')}</span>
    </div>

    <fieldset class="field full photo-box" aria-describedby="photos-hint">
      <legend>{t('videoNew.photosTitle')}</legend>
      <p class="hint" id="photos-hint">{t('videoNew.photosHint')}</p>
      <div class="choices" role="radiogroup" aria-label={t('videoNew.photoSource')}>
        <label class="choice"><input type="radio" name="photoSource" value="web" bind:group={photoSource} /> {t('videoNew.photoSourceWeb')}</label>
        <label class="choice"><input type="radio" name="photoSource" value="user" bind:group={photoSource} /> {t('videoNew.photoSourceUser')}</label>
      </div>
      <span class="hint">{photoSource === 'user' ? t('videoNew.photoSourceUserHint') : t('videoNew.photoSourceWebHint')}</span>
      <div class="photo-rows">
        {#each photoRows as row, index (row.id)}
          <div class="photo-row">
            <span class="photo-num" aria-hidden="true">{index + 1}</span>
            <div class="field">
              <label for="photoFile-{row.id}">{t('videoNew.photoFile')}{index === 0 ? ' · ' + t('videoNew.photoFirst') : ''}</label>
              <input id="photoFile-{row.id}" name="photoFile_{row.id}" type="file" accept="image/png,image/jpeg,image/webp" aria-describedby="photos-hint" />
            </div>
            <div class="field">
              <label for="photoUrl-{row.id}">{t('videoNew.photoOr')}</label>
              <input id="photoUrl-{row.id}" name="photoUrl_{row.id}" type="url" bind:value={row.url} placeholder="https://…" aria-describedby="photos-hint" />
            </div>
            <div class="field">
              <label for="photoCaption-{row.id}">{t('videoNew.photoCaption')}</label>
              <input id="photoCaption-{row.id}" name="photoCaption_{row.id}" type="text" maxlength="160" bind:value={row.caption} placeholder={t('videoNew.photoCaptionPlaceholder')} />
            </div>
            <button type="button" class="btn ghost sm photo-remove" onclick={() => removePhotoRow(row.id)} aria-label={t('videoNew.photoRemoveAria', { n: index + 1 })} title={t('videoNew.photoRemove')}>
              <Icon name="close" />
            </button>
          </div>
        {/each}
      </div>
      <div>
        <button type="button" class="btn ghost sm" onclick={addPhotoRow} disabled={photoRows.length >= PHOTO_MAX}>
          <Icon name="add" /> {t('videoNew.photoAdd', { n: photoRows.length, max: PHOTO_MAX })}
        </button>
      </div>
      <span class="hint">{t('videoNew.photoCaptionHint')}</span>
    </fieldset>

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
    <button class="btn" type="submit"><Icon name="play--filled" /> {t('videoNew.submit')}</button>
    <a class="btn ghost" href="/videos">{t('common.cancel')}</a>
    <span class="mute small">{t('videoNew.footer')}</span>
  </div>
</form>

<style>
  .photo-box { border: 1px solid var(--border); background: var(--surface); padding: 14px 16px; gap: 10px; }
  .photo-box > legend { font-size: 14px; font-weight: 600; color: var(--text); padding: 0 4px; margin-left: -4px; }
  .photo-box .hint { margin: 0; }
  .photo-rows { display: flex; flex-direction: column; gap: 10px; }
  .photo-row { display: grid; grid-template-columns: 24px minmax(0, 1fr) minmax(0, 1fr) minmax(0, 1fr) 32px; gap: 10px; align-items: end; padding: 10px; background: var(--bg); border: 1px solid var(--border); }
  .photo-num { width: 22px; height: 22px; border-radius: 50%; background: var(--surface); border: 1px solid var(--border-strong); display: grid; place-items: center; font: 500 11px/1 var(--mono); color: var(--text-2); margin-bottom: 9px; }
  .photo-remove { width: 32px; height: 32px; padding: 0; }
  @media (max-width: 820px) {
    .photo-row { grid-template-columns: 24px minmax(0, 1fr) 32px; }
    .photo-row .field { grid-column: 2; }
    .photo-remove { grid-column: 3; grid-row: 1; align-self: start; }
    .photo-num { grid-row: 1; align-self: start; margin-top: 20px; }
  }
</style>
