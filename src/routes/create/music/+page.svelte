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
    characterId?: string;
    syncBeats?: boolean;
    watermark?: boolean;
    reviewMode?: boolean;
    photoSource?: string;
    photos?: { id: string; url: string; caption: string }[];
  };
  const MOODS = ['sad', 'energetic', 'calm', 'tense', 'cheerful', 'romantic'] as const;
  const MUSIC_ACCEPT = ['.mp3', '.wav', '.m4a', '.flac', '.ogg', 'audio/*'];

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
  let characterIdText = $state(untrack(() => v.characterId ?? characterForChannel(nicheIdText)));
  let presetIdText = $state(untrack(() => String(v.presetId ?? presetForChannel(nicheIdText, String(data.defaults.default_preset_id)))));
  let syncBeats = $state(untrack(() => v.syncBeats ?? true));
  let hasFile = $state(false);
  let songSeconds = $state<number | null>(null);
  // AI suggestion for topic, style and mood from the song's title and artist.
  type Idea = { topic: string; styleId: number; styleName: string; mood: string | null; reason: string | null };
  let aiBusy = $state(false);
  let aiError = $state<string | null>(null);
  let aiMeta = $state<string | null>(null);
  let aiIdea = $state<Idea | null>(null);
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

  function applyIdea(idea: Idea) {
    topicText = idea.topic;
    styleIdText = String(idea.styleId);
    if (idea.mood) moodText = idea.mood;
  }

  async function suggestIdea() {
    aiBusy = true;
    aiError = null;
    aiIdea = null;
    try {
      const res = await fetch('/create/suggest', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          mode: 'music',
          song: songText,
          artist: artistText,
          topic: topicText,
          mood: moodText,
          nicheId: nicheIdText,
          styleId: styleIdText
        })
      });
      const payload = await res.json();
      if (!res.ok) throw new Error(payload.error ?? t('errors.assist.suggest'));
      aiMeta = `${payload.provider} · ${payload.model} · ${payload.tokensIn}/${payload.tokensOut} ${t('common.token')}`;
      const idea: Idea = {
        topic: payload.topic,
        styleId: payload.styleId,
        styleName: payload.styleName,
        mood: payload.mood ?? null,
        reason: payload.reason ?? null
      };
      // An empty topic is filled at once; an existing draft is offered for approval before replacing it.
      if (!topicText.trim()) {
        applyIdea(idea);
        aiMeta = `${aiMeta} · ${t('createMusic.suggestPicks', { style: idea.styleName, mood: idea.mood ? t(`createMusic.mood.${idea.mood}` as MessageKey) : t('createMusic.moodAuto') })}${idea.reason ? ` · ${idea.reason}` : ''}`;
      } else {
        aiIdea = idea;
      }
    } catch (e) {
      aiError = e instanceof Error ? e.message : t('errors.assist.suggest');
    } finally {
      aiBusy = false;
    }
  }

  /** Duration comes from the song file when the user has not typed one; capped by the studio setting. */
  function onSongFile(files: readonly File[]) {
    const file = files[0] ?? null;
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

<svelte:head>
  <title>{t('createMusic.pageTitle')}</title>
</svelte:head>

<div class="page-head">
  <div class="titles">
    <Breadcrumb noTrailingSlash style="margin-bottom:8px">
      <BreadcrumbItem href="/videos">{t('nav.create')}</BreadcrumbItem>
      <BreadcrumbItem isCurrentPage>{t('nav.create.music')}</BreadcrumbItem>
    </Breadcrumb>
    <h1>{t('createMusic.title')}</h1>
    <p class="sub">{t('createMusic.sub')}</p>
  </div>
</div>

{#if data.styles.length === 0}
  <InlineNotification kind="warning" lowContrast hideCloseButton title={t('videoNew.noStyles')} style="margin-bottom:16px">
    <a href="/styles">{t('videoNew.syncLibrary')}</a>
  </InlineNotification>
{/if}

<form method="POST" enctype="multipart/form-data">
  <Tile>
    <input type="hidden" name="sourceLink" value={data.prefill.link} />
    <div class="form-grid">
      <TextInput
        id="song"
        name="song"
        type="text"
        required
        maxlength={120}
        bind:value={songText}
        labelText={t('createMusic.song')}
        placeholder={t('createMusic.songPlaceholder')}
      />
      <TextInput
        id="artist"
        name="artist"
        type="text"
        required
        maxlength={120}
        bind:value={artistText}
        labelText={t('createMusic.artist')}
        placeholder={t('createMusic.artistPlaceholder')}
      />

      <div class="full">
        <label class="bx--label" for="music">{t('createMusic.file')}</label>
        <FileUploaderButton
          id="music"
          name="music"
          labelText={t('createMusic.file')}
          kind="tertiary"
          size="small"
          accept={MUSIC_ACCEPT}
          files={[]}
          on:change={(event) => onSongFile(event.detail)}
        />
        <p class="small mute" id="music-hint">
          {t('createMusic.fileHint')}{#if songSeconds}· {t('createMusic.detected', { seconds: songSeconds.toFixed(1) })}{/if}
        </p>
      </div>

      <TextInput
        id="duration"
        name="duration"
        type="number"
        min="3"
        max="600"
        step="1"
        value={durationText}
        labelText={t('createMusic.duration')}
        helperText={t('createMusic.durationHint', { max: data.defaults.music_max_duration })}
        on:input={(event) => {
          durationText = event.detail == null ? '' : String(event.detail);
          durationTouched = true;
        }}
      />
      <Select id="mood" name="mood" labelText={t('createMusic.mood')} bind:selected={moodText} helperText={t('createMusic.moodHint')}>
        <SelectItem value="" text={t('createMusic.moodAuto')} />
        {#each MOODS as mood}<SelectItem value={mood} text={t(`createMusic.mood.${mood}` as MessageKey)} />{/each}
      </Select>

      <div class="full">
        <Checkbox
          name="syncBeats"
          labelText={t('createMusic.sync')}
          bind:checked={syncBeats}
          disabled={!hasFile}
          helperText={hasFile ? t('createMusic.syncHint') : t('createMusic.syncLocked')}
        />
      </div>

      <div class="full">
        <div class="field-head">
          <label class="bx--label" for="topic">{t('createMusic.topic')}</label>
          <Button
            kind="ghost"
            size="small"
            icon={ICONS['magic-wand']}
            type="button"
            disabled={aiBusy || !songText.trim() || !artistText.trim()}
            on:click={suggestIdea}
          >
            {aiBusy ? t('videoNew.busy') : t('createMusic.suggestAI')}
          </Button>
        </div>
        <TextArea
          id="topic"
          name="topic"
          rows={4}
          bind:value={topicText}
          disabled={aiBusy}
          labelText={t('createMusic.topic')}
          hideLabel
          placeholder={t('createMusic.topicPlaceholder')}
          helperText={t('createMusic.topicHint')}
        />
        {#if aiError}
          <InlineNotification kind="error" lowContrast hideCloseButton title={aiError} style="margin-top:8px" />
        {:else if aiMeta}
          <p class="small mute" aria-live="polite">{aiMeta}</p>
        {/if}
        {#if aiIdea}
          <div class="ai-suggest" role="status">
            <p style="margin:0 0 6px">{aiIdea.topic}</p>
            <p class="small mute" style="margin:0 0 8px">
              {t('createMusic.suggestPicks', {
                style: aiIdea.styleName,
                mood: aiIdea.mood ? t(`createMusic.mood.${aiIdea.mood}` as MessageKey) : t('createMusic.moodAuto')
              })}{#if aiIdea.reason}· {aiIdea.reason}{/if}
            </p>
            <div class="row">
              <Button
                size="small"
                type="button"
                on:click={() => {
                  if (aiIdea) applyIdea(aiIdea);
                  aiIdea = null;
                }}
              >
                {t('videoNew.useSuggestion')}
              </Button>
              <Button kind="ghost" size="small" type="button" on:click={() => (aiIdea = null)}>{t('videoNew.ignore')}</Button>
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
        {#if channel?.description}<p class="small mute">{channel.description}</p>{/if}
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

      <div class="full">
        {#if channel?.illustration_only}
          <InlineNotification kind="info" lowContrast hideCloseButton title={t('videoNew.illustrationOnlyNote')} />
        {:else}
          <PhotoInput initialSource={v.photoSource} initialPhotos={v.photos} />
        {/if}
      </div>

      <div class="full">
        <Checkbox
          name="watermark"
          labelText={t('videoNew.watermark')}
          checked={v.watermark ?? true}
          disabled={!nicheIdText}
          helperText={nicheIdText ? t('videoNew.watermarkHint') : t('videoNew.watermarkNoChannel')}
        />
      </div>
      <div class="full">
        <Checkbox
          name="reviewMode"
          labelText={t('videoNew.review')}
          checked={v.reviewMode ?? data.defaults.review_mode}
          helperText={t('videoNew.reviewHint')}
        />
      </div>
    </div>

    {#if form?.error}
      <InlineNotification kind="error" lowContrast hideCloseButton title={form.error} role="alert" style="margin-top:12px" />
    {/if}

    <div class="row" style="margin-top:16px">
      <Button type="submit" disabled={aiBusy} icon={ICONS['play--filled']}>{t('createMusic.submit')}</Button>
      <Button kind="ghost" href="/videos">{t('common.cancel')}</Button>
      <span class="mute small">{t('createMusic.footer')}</span>
    </div>
  </Tile>
</form>
