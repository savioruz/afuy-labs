<script lang="ts">
  import { untrack } from 'svelte';
  import {
    Breadcrumb,
    BreadcrumbItem,
    Button,
    Checkbox,
    FileUploaderButton,
    InlineNotification,
    Select,
    SelectItem,
    TextArea,
    TextInput,
    Tile
  } from 'carbon-components-svelte';
  import { ICONS } from '#lib/icons.js';
  import PhotoInput from '#lib/components/PhotoInput.svelte';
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
    characterId?: string;
    photoSource?: string;
    photos?: { id: string; url: string; caption: string }[];
  };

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
  let characterIdText = $state(untrack(() => v.characterId ?? characterForChannel(nicheIdText)));
  let presetIdText = $state(untrack(() => String(v.presetId ?? presetForChannel(nicheIdText, String(data.defaults.default_preset_id)))));
  let topicText = $state('');
  let aiBusy = $state(false);
  let aiError = $state<string | null>(null);
  let aiSuggestion = $state<string | null>(null);
  let aiMeta = $state<string | null>(null);
  let autoBusy = $state(false);
  let autoError = $state<string | null>(null);
  let autoResult = $state<{
    reason: string | null;
    styleName: string | null;
    voice: string | null;
    voiceLabel: string | null;
    nicheName: string | null;
    newNiche: string | null;
  } | null>(null);
  let newNicheText = $state('');
  const channel = $derived(data.niches.find((niche) => String(niche.id) === nicheIdText) ?? null);

  /** A channel publishes on its platforms: keep the chosen preset when it is one of them, else take the first. */
  function presetForChannel(nicheId: string, current: string): string {
    const ids = (data.niches.find((niche) => String(niche.id) === nicheId)?.platform_ids ?? []).filter((id) =>
      data.presets.some((p) => p.id === id)
    );
    return !ids.length || ids.includes(Number(current)) ? current : String(ids[0]);
  }

  function characterForChannel(nicheId: string): string {
    const id = data.niches.find((niche) => String(niche.id) === nicheId)?.default_character_id;
    return id && data.characters.some((character) => character.id === id) ? String(id) : '';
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
      characterIdText = characterForChannel(nicheIdText);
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

<svelte:head>
  <title>{t('videoNew.pageTitle')}</title>
</svelte:head>

<Breadcrumb noTrailingSlash style="margin-bottom:12px">
  <BreadcrumbItem href="/videos">{t('nav.videos')}</BreadcrumbItem>
  <BreadcrumbItem isCurrentPage>{t('videoNew.breadcrumb')}</BreadcrumbItem>
</Breadcrumb>
<div class="page-head">
  <div class="titles">
    <h1>{t('videoNew.title')}</h1>
    <p class="sub">{t('videoNew.sub')}</p>
  </div>
</div>

{#if data.styles.length === 0}
  <InlineNotification kind="warning" lowContrast hideCloseButton title={t('videoNew.noStyles')} style="margin-bottom:16px">
    <a href="/styles">{t('videoNew.syncLibrary')}</a>
  </InlineNotification>
{/if}

<Tile>
  <form method="POST" enctype="multipart/form-data">
    {#if data.prefill?.topicId}
      <input type="hidden" name="topicId" value={data.prefill.topicId} />
      <InlineNotification
        kind="info"
        lowContrast
        hideCloseButton
        title={t('videoNew.fromTopic', { id: data.prefill.topicId })}
        style="margin-bottom:16px"
      />
    {/if}

    <div class="full" style="margin-bottom:16px">
      <div class="field-head">
        <label class="bx--label" for="topic">{t('videoNew.topic')}</label>
        <Button kind="ghost" size="small" icon={ICONS['magic-wand']} type="button" disabled={autoBusy || aiBusy} on:click={fillFromTopic}>
          {autoBusy ? t('videoNew.busy') : t('videoNew.autoFill')}
        </Button>
      </div>
      <TextArea
        id="topic"
        name="topic"
        labelText={t('videoNew.topic')}
        hideLabel
        bind:value={topicText}
        rows={4}
        disabled={autoBusy}
        placeholder={t('videoNew.topicPlaceholder')}
        helperText={t('videoNew.topicHint')}
      />
      {#if autoError}
        <InlineNotification kind="error" lowContrast hideCloseButton title={autoError} style="margin-top:8px" />
      {:else if autoResult}
        <div class="ai-suggest" role="status">
          <p style="margin:0 0 4px">
            {t('videoNew.autoResult', {
              style: autoResult.styleName ?? '—',
              niche: autoResult.nicheName ?? '—',
              duration: durationText,
              language: languageText,
              voice: autoResult.voiceLabel ?? t('video.meta.voiceDefault')
            })}
          </p>
          {#if autoResult.reason}<p class="mute small" style="margin:0">{autoResult.reason}</p>{/if}
        </div>
      {/if}
    </div>

    <div class="form-grid">
      <div class="full">
        <TextInput
          id="title"
          name="title"
          labelText={t('videoNew.titleLabel')}
          required
          minlength={3}
          maxlength={120}
          bind:value={titleText}
          placeholder={t('videoNew.titlePlaceholder')}
        />
      </div>
      <div class="full">
        <div class="field-head">
          <label class="bx--label" for="brief">{t('videoNew.briefLabel')}</label>
          <Button kind="ghost" size="small" icon={ICONS.idea} type="button" disabled={aiBusy || autoBusy} on:click={suggest}>
            {aiBusy ? t('videoNew.busy') : t('videoNew.suggestAI')}
          </Button>
        </div>
        <TextArea
          id="brief"
          name="brief"
          labelText={t('videoNew.briefLabel')}
          hideLabel
          required
          minlength={10}
          rows={6}
          bind:value={briefText}
          disabled={aiBusy}
          placeholder={t('videoNew.briefPlaceholder')}
          helperText={t('videoNew.briefHint')}
        />
        {#if aiError}
          <InlineNotification kind="error" lowContrast hideCloseButton title={aiError} style="margin-top:8px" />
        {:else if aiMeta}
          <p class="small mute" aria-live="polite">{aiMeta}</p>
        {/if}
        {#if aiSuggestion}
          <div class="ai-suggest" role="status">
            <p style="margin:0 0 8px">{aiSuggestion}</p>
            <div class="row">
              <Button
                size="small"
                type="button"
                on:click={() => {
                  briefText = aiSuggestion ?? '';
                  aiSuggestion = null;
                }}
              >
                {t('videoNew.useSuggestion')}
              </Button>
              <Button
                kind="ghost"
                size="small"
                type="button"
                on:click={() => {
                  aiSuggestion = null;
                }}
              >
                {t('videoNew.ignore')}
              </Button>
            </div>
          </div>
        {/if}
      </div>

      <Select id="styleId" name="styleId" labelText={t('videoNew.style')} required bind:selected={styleIdText}>
        {#each data.styles as style}
          <SelectItem
            value={String(style.id)}
            text={`${style.name}${style.category ? ` · ${style.category}` : ''}${style.requires_image_gen ? ' ✦' : ''}`}
          />
        {/each}
      </Select>

      <div>
        <Select
          id="nicheId"
          name="nicheId"
          labelText={t('videoNew.niche')}
          bind:selected={nicheIdText}
          on:change={(event) => {
            const id = (event.currentTarget as HTMLSelectElement).value;
            presetIdText = presetForChannel(id, presetIdText);
            characterIdText = characterForChannel(id);
          }}
        >
          <SelectItem value="" text={t('videoNew.nicheAuto')} />
          {#each data.niches as niche}
            <SelectItem value={String(niche.id)} text={`${niche.name}${niche.handle ? ` · ${niche.handle}` : ''}`} />
          {/each}
        </Select>
        {#if channel?.description}
          <p class="small mute">{channel.description}</p>
        {:else if newNicheText && !nicheIdText}
          <p class="small mute">{t('videoNew.newNicheHint', { name: newNicheText })} <a href="/niches">{t('videoNew.openChannels')}</a></p>
        {:else}
          <p class="small mute">{t('videoNew.nicheEmptyHint')}</p>
        {/if}
      </div>
      <Select id="characterId" name="characterId" labelText={t('videoNew.character')} bind:selected={characterIdText}>
        <SelectItem value="" text={t('videoNew.characterNone')} />
        {#each data.characters as character (character.id)}
          <SelectItem value={String(character.id)} text={character.name} />
        {/each}
      </Select>

      <Select id="presetId" name="presetId" labelText={t('videoNew.preset')} required bind:selected={presetIdText}>
        {#each data.presets as p}
          <SelectItem value={String(p.id)} text={`${p.name} · ${p.width}×${p.height} · ${p.fps} fps`} />
        {/each}
      </Select>

      <TextInput
        id="duration"
        name="duration"
        type="number"
        min="5"
        max="600"
        step="1"
        required
        labelText={t('videoNew.duration')}
        value={durationText}
        helperText={t('videoNew.durationHint')}
        on:input={(event) => (durationText = event.detail == null ? '' : String(event.detail))}
      />
      <TextInput
        id="language"
        name="language"
        type="text"
        labelText={t('videoNew.language')}
        bind:value={languageText}
        placeholder="id, en, zh…"
        helperText={t('videoNew.languageHint')}
      />

      <TextInput
        id="voice"
        name="voice"
        type="text"
        labelText={t('videoNew.voice')}
        bind:value={voiceText}
        placeholder={t('videoNew.voicePlaceholder')}
        helperText={t('videoNew.voiceHint')}
      />
      <div>
        <label class="bx--label" for="music">{t('videoNew.music')}</label>
        <FileUploaderButton
          id="music"
          name="music"
          labelText={t('videoNew.music')}
          kind="tertiary"
          size="small"
          accept={['.mp3', '.wav', '.m4a', '.flac', '.ogg', 'audio/*']}
        />
        <p class="small mute">{t('videoNew.musicHint')}</p>
      </div>

      <div class="full">
        {#if channel?.illustration_only}
          <InlineNotification kind="info" lowContrast hideCloseButton title={t('videoNew.illustrationOnlyNote')} />
        {:else}
          <PhotoInput initialSource={v.photoSource} initialPhotos={v.photos} />
        {/if}
      </div>

      <div class="full">
        <Checkbox
          id="watermark"
          name="watermark"
          labelText={t('videoNew.watermark')}
          helperText={nicheIdText ? t('videoNew.watermarkHint') : t('videoNew.watermarkNoChannel')}
          checked={v.watermark ?? true}
          disabled={!nicheIdText}
        />
      </div>
      <div class="full">
        <Checkbox
          id="reviewMode"
          name="reviewMode"
          labelText={t('videoNew.review')}
          helperText={t('videoNew.reviewHint')}
          checked={v.reviewMode ?? data.defaults.review_mode}
        />
      </div>
    </div>

    {#if form?.error}<InlineNotification kind="error" lowContrast hideCloseButton title={form.error} style="margin-top:12px" />{/if}

    <div class="row" style="margin-top:16px">
      <Button type="submit" disabled={aiBusy || autoBusy} icon={ICONS['play--filled']}>{t('videoNew.submit')}</Button>
      <Button href="/videos" kind="ghost">{t('common.cancel')}</Button>
      <span class="mute small">{t('videoNew.footer')}</span>
    </div>
  </form>
</Tile>
