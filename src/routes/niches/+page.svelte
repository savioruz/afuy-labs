<script lang="ts">
  import { tick } from 'svelte';
  import { enhance } from '$app/forms';
  import { page } from '$app/state';
  import type { SubmitFunction } from './$types';
  import Icon from '#lib/components/Icon.svelte';
  import { fmtDate } from '#lib/format.js';
  import { useT } from '#lib/i18n/context.ts';
  import type { MessageKey } from '#lib/i18n/index.ts';

  let { data, form } = $props();
  const t = useT();

  type Channel = (typeof data.channels)[number];
  const STATUSES = ['inbox', 'planned', 'used', 'dropped'] as const;

  const selected = $derived(typeof data.scope === 'number' ? (data.channels.find((channel) => channel.id === data.scope) ?? null) : null);
  const classified = $derived(form?.classified ?? null);
  /** A classification can move its topic out of the topics shown; its result is then shown above the list. */
  const classifiedElsewhere = $derived(classified && !data.topics.some((topic) => topic.id === classified.id) ? classified : null);
  const totalInScope = $derived(Object.values(data.statusCounts).reduce((sum, n) => sum + (n ?? 0), 0));
  const presetName = (id: number) => data.presets.find((preset) => preset.id === id)?.name;

  /** Topic list URL for a channel scope and status. */
  function link(scope: number | 'none' | null, status = '') {
    const query = new URLSearchParams();
    if (scope !== null) query.set('channel', String(scope));
    if (status) query.set('status', status);
    const text = query.toString();
    return text ? `/niches?${text}` : '/niches';
  }

  /** Action URL that keeps the current filters, so the page after a submit shows the same topics. */
  const action = (name: string) => `${page.url.search || '?'}${page.url.search ? '&' : ''}/${name}`;

  const videoLink = (params: Record<string, string | number | null>) =>
    `/create/topic?${new URLSearchParams(Object.entries(params).flatMap(([key, value]) => (value === null || value === '' ? [] : [[key, String(value)]])))}`;

  // ---- channel dialog
  let dialog: HTMLDialogElement | undefined = $state();
  let editing = $state<Channel | null>(null);
  let dialogKey = $state(0);
  let dialogError = $state<string | null>(null);
  let aboutDraft = $state('');

  async function openChannel(channel: Channel | null) {
    editing = channel;
    aboutDraft = channel?.description ?? '';
    dialogError = null;
    dialogKey += 1;
    await tick();
    dialog?.showModal();
    document.getElementById('channel-name')?.focus();
  }

  /** A rejected channel keeps the dialog open with what was typed; a saved one closes it. */
  const saveChannel: SubmitFunction = () => async ({ result, update }) => {
    if (result.type === 'failure') {
      dialogError = String(result.data?.error ?? t('errors.generic'));
      return;
    }
    dialog?.close();
    await update();
  };

  /** Inline controls: the selects show the saved value, so the form must not reset to its first option. */
  const keep: SubmitFunction = () => async ({ update }) => update({ reset: false });

  const confirmFirst = (message: string): SubmitFunction => ({ cancel }) => {
    if (!confirm(message)) cancel();
    return async ({ update }) => update({ reset: false });
  };

  let classifying = $state<number | null>(null);
  const classify = (id: number): SubmitFunction => () => {
    classifying = id;
    return async ({ update }) => {
      await update({ reset: false });
      classifying = null;
    };
  };

  const submitOnChange = (event: Event) => (event.currentTarget as HTMLSelectElement).form?.requestSubmit();
</script>

<svelte:head><title>{t('niches.pageTitle')}</title></svelte:head>

{#snippet verdict(result: NonNullable<typeof classified>, standalone = false)}
  <div class="ai-suggest" role="status">
    {#if standalone}<p class="small mute" style="margin:0 0 4px">{result.topic}</p>{/if}
    <p class="verdict">
      <b>{result.nicheId ? t('niches.classifiedInto', { channel: result.channelName ?? '—' }) : t('niches.classifiedNone')}</b>
      {#if !result.nicheId && result.suggested}<span class="mute">{t('niches.suggestedChannel', { name: result.suggested })}</span>{/if}
      <span class="small faint">{t('niches.confidence', { pct: Math.round(result.confidence * 100), classifier: result.classifier })}</span>
    </p>
    {#if result.reason}<p class="small mute" style="margin:4px 0 0">{result.reason}</p>{/if}
    <p class="small" style="margin:6px 0 0"><b>{result.title}</b> · {result.duration} s</p>
    <p class="small mute" style="margin:4px 0 10px">{result.brief}</p>
    <div class="btn-row">
      <a class="btn sm" href={videoLink({ topic: result.title, brief: result.brief, duration: result.duration, topicId: result.id, nicheId: result.nicheId })}>{t('niches.fromTopic')}</a>
      {#if standalone && result.nicheId}<a class="btn ghost sm" href={link(result.nicheId)}>{t('niches.openChannelTopics', { name: result.channelName ?? '—' })}</a>{/if}
    </div>
  </div>
{/snippet}

<div class="page-head">
  <div class="titles">
    <h1>{t('niches.title')}</h1>
    <p class="sub">{t('niches.sub')}</p>
  </div>
  <div class="page-actions">
    <button class="btn" type="button" onclick={() => openChannel(null)}><Icon name="add" /> {t('niches.newChannel')}</button>
  </div>
</div>

<div aria-live="polite">
  {#if form?.ok}<div class="banner ok"><Icon name="checkmark--filled" /><div class="banner-body">{form.ok}</div></div>{/if}
  {#if form?.error}<div class="banner error" role="alert"><Icon name="warning--filled" /><div class="banner-body">{form.error}</div></div>{/if}
</div>

<!-- ───────────── channels ───────────── -->
{#if data.channels.length === 0}
  <div class="empty">
    <h3>{t('niches.emptyChannelsTitle')}</h3>
    <p>{t('niches.emptyChannelsBody')}</p>
    <button class="btn" type="button" onclick={() => openChannel(null)}><Icon name="add" /> {t('niches.firstChannel')}</button>
  </div>
{:else}
  <ul class="channels" aria-label={t('niches.channelsLabel')}>
    {#each data.channels as channel (channel.id)}
      {@const current = selected?.id === channel.id}
      <li class="channel" class:current>
        <div class="channel-head">
          {#if channel.logo_path}<img class="channel-logo" src="/files/{channel.logo_path}" alt="" />{/if}
          <div class="channel-title">
            <h2><a href={link(current ? null : channel.id)} aria-current={current ? 'true' : undefined}>{channel.name}</a></h2>
            {#if channel.handle}<span class="mono faint">{channel.handle}</span>{/if}
          </div>
          <button type="button" class="icon-btn" title={t('niches.editChannel', { name: channel.name })} aria-label={t('niches.editChannel', { name: channel.name })} onclick={() => openChannel(channel)}>
            <Icon name="edit" />
          </button>
          <form method="POST" action={action('deleteChannel')} class="inline-form" use:enhance={confirmFirst(t('niches.deleteChannelConfirm', { name: channel.name }))}>
            <input type="hidden" name="id" value={channel.id} />
            <button class="icon-btn danger" title={t('niches.deleteChannel', { name: channel.name })} aria-label={t('niches.deleteChannel', { name: channel.name })}><Icon name="trash-can" /></button>
          </form>
        </div>

        <div class="platforms">
          {#each channel.platform_ids as id}
            {#if presetName(id)}<span class="tag blue">{presetName(id)}</span>{/if}
          {:else}
            <span class="tag yellow">{t('niches.noPlatforms')}</span>
          {/each}
        </div>

        {#if channel.description}
          <p class="about">{channel.description}</p>
        {:else}
          <button type="button" class="missing" onclick={() => openChannel(channel)}><Icon name="information" /> {t('niches.aboutMissing')}</button>
        {/if}
        {#if channel.audience}
          <p class="audience small mute"><Icon name="user--multiple" /> <span>{channel.audience}</span></p>
        {/if}

        <div class="channel-foot">
          <a class="small mute" href={link(channel.id)}>{t('niches.stats', { topics: channel.topic_count, inbox: channel.inbox_count, videos: channel.video_count })}</a>
          <span class="spacer"></span>
          <a class="btn ghost xs" href={videoLink({ nicheId: channel.id })}><Icon name="video" /> {t('niches.createVideo')}</a>
        </div>
      </li>
    {/each}
  </ul>
{/if}

<!-- ───────────── topics ───────────── -->
<section class="section" aria-labelledby="topics-heading">
  <div class="section-head">
    <h2 id="topics-heading">
      {selected ? t('niches.topicsFor', { name: selected.name }) : data.scope === 'none' ? t('niches.topicsUnassigned') : t('niches.topicsTitle')}
    </h2>
    <nav class="scope" aria-label={t('niches.scopeLabel')}>
      <a href={link(null)} aria-current={data.scope === null ? 'page' : undefined}>{t('niches.filter.all')}</a>
      <a href={link('none')} aria-current={data.scope === 'none' ? 'page' : undefined}>{t('niches.filter.none', { n: data.unassigned })}</a>
    </nav>
  </div>

  <form class="panel add-topics" method="POST" action={action('addTopics')} use:enhance>
    <div class="field">
      <label for="topics">{t('niches.addTopicsLabel')}</label>
      <textarea id="topics" name="topics" rows="3" required placeholder={t('niches.addTopicsPlaceholder')} aria-describedby="topics-hint"></textarea>
      <span class="hint" id="topics-hint">{t('niches.addTopicsHint')}</span>
    </div>
    <div class="add-side">
      <div class="field">
        <label for="topic-channel">{t('niches.addTo')}</label>
        <select id="topic-channel" name="nicheId" value={selected ? String(selected.id) : ''}>
          <option value="">{t('niches.noChannelOption')}</option>
          {#each data.channels as channel}<option value={String(channel.id)}>{channel.name}</option>{/each}
        </select>
      </div>
      <button class="btn"><Icon name="add" /> {t('niches.addTopics')}</button>
    </div>
  </form>

  <nav class="tabs" aria-label={t('niches.statusTabsLabel')}>
    <a class="tab" class:active={!data.status} aria-current={!data.status ? 'page' : undefined} href={link(data.scope)}>
      {t('niches.tab.all')} <span class="mute">({totalInScope})</span>
    </a>
    {#each STATUSES as key}
      <a class="tab" class:active={data.status === key} aria-current={data.status === key ? 'page' : undefined} href={link(data.scope, key)}>
        {t(`niches.status.${key}` as MessageKey)} <span class="mute">({data.statusCounts[key] ?? 0})</span>
      </a>
    {/each}
  </nav>

  {#if classifiedElsewhere}<div class="classified-elsewhere">{@render verdict(classifiedElsewhere, true)}</div>{/if}

  {#if data.topics.length === 0}
    <div class="empty">
      {#if data.status}
        <h3>{t('niches.emptyFilteredTitle')}</h3>
        <p>{t('niches.emptyFilteredBody')}</p>
        <a class="btn ghost" href={link(data.scope)}>{t('niches.tab.all')}</a>
      {:else}
        <h3>{t('niches.emptyTopicsTitle')}</h3>
        <p>{t('niches.emptyTopicsBody')}</p>
      {/if}
    </div>
  {:else}
    <ul class="topics">
      {#each data.topics as topic (topic.id)}
        <li class="topic">
          <div class="topic-main">
            <p class="topic-text">{topic.topic}</p>
            <p class="small faint topic-meta">
              <span>{topic.source === 'ai' ? t('niches.source.ai') : t('niches.source.manual')}</span>
              <span>{fmtDate(topic.created_at, data.locale)}</span>
              {#if topic.video_count}<span>{t('niches.videoCount', { n: topic.video_count })}</span>{/if}
              {#if topic.classifier}<span>{t('niches.confidence', { pct: Math.round(Number(topic.confidence ?? 0) * 100), classifier: topic.classifier })}</span>{/if}
            </p>
            {#if topic.reason}<p class="small mute reason">{topic.reason}</p>{/if}
            {#if topic.source_url}<p class="small"><a href={topic.source_url} target="_blank" rel="noreferrer">{t('niches.sourceVideo')}</a></p>{/if}

            {#if classified?.id === topic.id}{@render verdict(classified)}{/if}
          </div>

          <div class="topic-controls">
            <form method="POST" action={action('move')} use:enhance={keep}>
              <input type="hidden" name="id" value={topic.id} />
              <select name="nicheId" value={topic.niche_id ? String(topic.niche_id) : ''} aria-label={t('niches.channelLabel', { topic: topic.topic })} onchange={submitOnChange}>
                <option value="">{t('niches.noChannelOption')}</option>
                {#each data.channels as channel}<option value={String(channel.id)}>{channel.name}</option>{/each}
              </select>
            </form>
            <form method="POST" action={action('status')} use:enhance={keep}>
              <input type="hidden" name="id" value={topic.id} />
              <select name="status" value={topic.status} class="status-{topic.status}" aria-label={t('niches.statusLabel', { topic: topic.topic })} onchange={submitOnChange}>
                {#each STATUSES as key}<option value={key}>{t(`niches.status.${key}` as MessageKey)}</option>{/each}
              </select>
            </form>
            <form method="POST" action={action('classify')} use:enhance={classify(topic.id)}>
              <input type="hidden" name="id" value={topic.id} />
              <button class="btn ghost xs" disabled={classifying !== null} aria-busy={classifying === topic.id}>
                <Icon name="magic-wand" /> {classifying === topic.id ? t('niches.classifying') : t('niches.classify')}
              </button>
            </form>
            <a class="btn secondary xs" href={videoLink({ topic: topic.topic, brief: topic.brief ?? '', duration: topic.duration_s ?? '', topicId: topic.id, nicheId: topic.niche_id })}><Icon name="video" /> {t('niches.createVideo')}</a>
            <form method="POST" action={action('deleteTopic')} use:enhance={confirmFirst(t('niches.deleteTopicConfirm', { topic: topic.topic }))}>
              <input type="hidden" name="id" value={topic.id} />
              <button class="icon-btn danger" title={t('niches.deleteTopic', { topic: topic.topic })} aria-label={t('niches.deleteTopic', { topic: topic.topic })}><Icon name="trash-can" /></button>
            </form>
          </div>
        </li>
      {/each}
    </ul>
  {/if}
</section>

<!-- ───────────── channel dialog ───────────── -->
<dialog class="modal" bind:this={dialog} aria-labelledby="channel-dialog-title">
  {#key dialogKey}
    <form method="POST" enctype="multipart/form-data" action={action(editing ? 'updateChannel' : 'createChannel')} use:enhance={saveChannel}>
      <div class="modal-head">
        <h2 id="channel-dialog-title">{editing ? t('niches.dialog.editTitle') : t('niches.dialog.createTitle')}</h2>
        <span class="spacer"></span>
        <button type="button" class="icon-btn" aria-label={t('niches.dialog.close')} title={t('niches.dialog.close')} onclick={() => dialog?.close()}><Icon name="close" /></button>
      </div>
      <div class="modal-body">
        {#if dialogError}<div class="banner error" role="alert"><Icon name="warning--filled" /><div class="banner-body">{dialogError}</div></div>{/if}
        {#if editing}<input type="hidden" name="id" value={editing.id} />{/if}
        <div class="form-grid">
          <div class="field">
            <label for="channel-name">{t('niches.field.name')}</label>
            <input id="channel-name" name="name" type="text" required minlength="2" maxlength="60" autocomplete="off" value={editing?.name ?? ''} placeholder={t('niches.field.namePlaceholder')} />
          </div>
          <div class="field">
            <label for="channel-handle">{t('niches.field.handle')}</label>
            <input id="channel-handle" name="handle" type="text" maxlength="31" autocomplete="off" spellcheck="false" value={editing?.handle ?? ''} placeholder={t('niches.field.handlePlaceholder')} aria-describedby="channel-handle-hint" />
            <span class="hint" id="channel-handle-hint">{t('niches.field.handleHint')}</span>
          </div>
          <fieldset class="field full" aria-describedby="channel-platforms-hint">
            <legend class="label">{t('niches.field.platforms')}</legend>
            <div class="choices">
              {#each data.presets as preset}
                <label class="choice"><input type="checkbox" name="platforms" value={preset.id} checked={editing?.platform_ids.includes(preset.id) ?? false} /> {preset.name}</label>
              {/each}
            </div>
            <span class="hint" id="channel-platforms-hint">{t('niches.field.platformsHint')}</span>
          </fieldset>
          <div class="field full">
            <label for="channel-about">{t('niches.field.about')}</label>
            <textarea id="channel-about" name="description" rows="4" required minlength="20" maxlength="600" bind:value={aboutDraft} placeholder={t('niches.field.aboutPlaceholder')} aria-describedby="channel-about-hint"></textarea>
            <span class="hint" id="channel-about-hint">{t('niches.field.aboutHint', { n: aboutDraft.length })}</span>
          </div>
          <div class="field full">
            <label for="channel-audience">{t('niches.field.audience')}</label>
            <input id="channel-audience" name="audience" type="text" maxlength="200" value={editing?.audience ?? ''} placeholder={t('niches.field.audiencePlaceholder')} />
          </div>
          <div class="field full">
            <label for="channel-logo">{t('niches.field.logo')}</label>
            <div class="logo-row">
              {#if editing?.logo_path}<img class="logo-preview" src="/files/{editing.logo_path}" alt={t('niches.field.currentLogo')} />{/if}
              <input id="channel-logo" name="logo" type="file" accept="image/png,image/jpeg,image/webp" aria-describedby="channel-logo-hint" />
            </div>
            <span class="hint" id="channel-logo-hint">{t('niches.field.logoHint')}</span>
            {#if editing?.logo_path}
              <label class="check"><input type="checkbox" name="removeLogo" /> <span>{t('niches.field.removeLogo')}</span></label>
            {/if}
          </div>
        </div>
      </div>
      <div class="modal-foot">
        <button type="button" class="btn ghost" onclick={() => dialog?.close()}>{t('common.cancel')}</button>
        <button class="btn">{editing ? t('niches.save') : t('niches.create')}</button>
      </div>
    </form>
  {/key}
</dialog>

<style>
  .channels { list-style: none; margin: 0; padding: 0; display: grid; grid-template-columns: repeat(auto-fill, minmax(290px, 1fr)); gap: 12px; }
  .channel { background: var(--surface); border: 1px solid var(--border); border-top: 3px solid var(--border); display: flex; flex-direction: column; min-width: 0; }
  .channel.current { border-top-color: var(--accent); background: linear-gradient(var(--selected), var(--selected)) top / 100% 0 no-repeat, var(--surface); box-shadow: inset 0 0 0 1px var(--accent); }
  .channel-head { display: flex; align-items: flex-start; gap: 4px; padding: 12px 8px 0 16px; }
  .channel-logo { width: 40px; height: 40px; flex: 0 0 40px; object-fit: contain; margin: 2px 8px 0 0; background: var(--bg); border: 1px solid var(--border); }
  .logo-row { display: flex; gap: 12px; align-items: center; }
  .logo-preview { width: 56px; height: 56px; flex: 0 0 56px; object-fit: contain; background: var(--bg); border: 1px solid var(--border); }
  .channel-title { flex: 1; min-width: 0; padding-top: 4px; }
  .channel-title h2 { font-size: 15px; line-height: 20px; overflow-wrap: anywhere; }
  .channel-title h2 a { color: var(--text); }
  .channel-title h2 a:hover { color: var(--accent); }
  .platforms { display: flex; flex-wrap: wrap; gap: 6px; padding: 8px 16px 0; }
  .about { margin: 10px 16px 0; color: var(--text-2); font-size: 13px; line-height: 19px; display: -webkit-box; -webkit-line-clamp: 3; line-clamp: 3; -webkit-box-orient: vertical; overflow: hidden; }
  .missing { margin: 10px 16px 0; display: flex; gap: 8px; align-items: flex-start; text-align: left; background: var(--warn-bg); border: 0; border-left: 3px solid #f1c21b; padding: 8px 10px; font-size: 12px; line-height: 16px; color: var(--text); cursor: pointer; }
  .missing:hover { text-decoration: underline; }
  .audience { margin: 8px 16px 0; display: flex; gap: 6px; align-items: flex-start; }
  .channel-foot { margin-top: auto; display: flex; align-items: center; gap: 8px; flex-wrap: wrap; padding: 10px 12px 10px 16px; border-top: 1px solid var(--border); margin-top: 14px; }
  .icon-btn { width: 36px; height: 36px; }
  .icon-btn.danger:hover { color: var(--error); background: var(--error-bg); }

  .scope { margin-left: auto; display: flex; gap: 4px; flex-wrap: wrap; }
  .scope a { padding: 4px 10px; font-size: 13px; color: var(--text-2); border: 1px solid var(--border); background: var(--surface); }
  .scope a:hover { text-decoration: none; background: #e8e8e8; color: var(--text); }
  .scope a[aria-current='page'] { border-color: var(--accent); color: var(--accent); background: var(--selected); }

  .add-topics { display: grid; grid-template-columns: minmax(0, 1fr) 240px; gap: 16px; padding: 16px; margin-bottom: 16px; }
  .add-side { display: flex; flex-direction: column; gap: 12px; justify-content: flex-start; padding-top: 0; }
  .add-side .btn { width: 100%; }

  .topics { list-style: none; margin: 0; padding: 0; background: var(--surface); border: 1px solid var(--border); }
  .topic { display: grid; grid-template-columns: minmax(0, 1fr) minmax(260px, 380px); gap: 8px 16px; padding: 14px 16px; border-bottom: 1px solid var(--border); }
  .topic:last-child { border-bottom: 0; }
  .topic:hover { background: #fafafa; }
  .topic-text { margin: 0; font-size: 14px; line-height: 20px; overflow-wrap: anywhere; }
  .topic-meta { margin: 4px 0 0; display: flex; flex-wrap: wrap; gap: 4px 12px; }
  .reason { margin: 6px 0 0; }
  .classified-elsewhere { margin-bottom: 12px; }
  .verdict { margin: 0; align-items: baseline; display: flex; gap: 8px; flex-wrap: wrap; }
  .topic-controls { display: flex; flex-wrap: wrap; align-items: center; justify-content: flex-end; gap: 8px; align-self: start; }
  .topic-controls select { width: auto; min-height: 32px; height: 32px; padding: 4px 30px 4px 10px; font-size: 13px; background-position: calc(100% - 16px) 13px, calc(100% - 11px) 13px; max-width: 190px; }
  .topic-controls select.status-inbox { border-bottom-color: #f1c21b; }
  .topic-controls select.status-planned { border-bottom-color: var(--accent); }
  .topic-controls select.status-used { border-bottom-color: var(--ok); }

  @media (max-width: 820px) {
    .add-topics { grid-template-columns: 1fr; }
    .topic { grid-template-columns: 1fr; }
    .topic-controls { justify-content: flex-start; }
    .scope { margin-left: 0; }
  }
</style>
