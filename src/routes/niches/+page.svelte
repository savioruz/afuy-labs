<script lang="ts">
  import { tick } from 'svelte';
  import { enhance } from '$app/forms';
  import { page } from '$app/state';
  import type { SubmitFunction } from './$types';
  import {
    Button,
    Checkbox,
    EmptyState,
    FileUploader,
    FormGroup,
    InlineNotification,
    Modal,
    NotificationActionButton,
    Select,
    SelectItem,
    Tab,
    Tabs,
    Tag,
    TextArea,
    TextInput,
    Tile
  } from 'carbon-components-svelte';
  import { Add, Edit, MagicWand, TrashCan, UserMultiple, Video } from 'carbon-icons-svelte';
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
  let dialogOpen = $state(false);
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
    dialogOpen = true;
  }

  /** A rejected channel keeps the dialog open with what was typed; a saved one closes it. */
  const saveChannel: SubmitFunction =
    () =>
    async ({ result, update }) => {
      if (result.type === 'failure') {
        dialogError = String(result.data?.error ?? t('errors.generic'));
        return;
      }
      dialogOpen = false;
      await update();
    };

  /** Inline controls: the selects show the saved value, so the form must not reset to its first option. */
  const keep: SubmitFunction =
    () =>
    async ({ update }) =>
      update({ reset: false });

  const confirmFirst =
    (message: string): SubmitFunction =>
    ({ cancel }) => {
      if (!confirm(message)) cancel();
      return async ({ update }) => update({ reset: false });
    };

  let classifying = $state<number | null>(null);
  const classify =
    (id: number): SubmitFunction =>
    () => {
      classifying = id;
      return async ({ update }) => {
        await update({ reset: false });
        classifying = null;
      };
    };

  const submitOnChange = (event: Event) => (event.target as HTMLSelectElement).form?.requestSubmit();

  const statusTab = $derived(data.status ? STATUSES.indexOf(data.status as (typeof STATUSES)[number]) + 1 : 0);
</script>

<svelte:head>
  <title>{t('niches.pageTitle')}</title>
</svelte:head>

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
    <div class="row" style="gap:8px">
      <Button
        size="small"
        href={videoLink({
          topic: result.title,
          brief: result.brief,
          duration: result.duration,
          topicId: result.id,
          nicheId: result.nicheId
        })}
      >
        {t('niches.fromTopic')}
      </Button>
      {#if standalone && result.nicheId}
        <Button kind="ghost" size="small" href={link(result.nicheId)}>
          {t('niches.openChannelTopics', { name: result.channelName ?? '—' })}
        </Button>
      {/if}
    </div>
  </div>
{/snippet}

<div class="page-head">
  <div class="titles">
    <h1>{t('niches.title')}</h1>
    <p class="sub">{t('niches.sub')}</p>
  </div>
  <div class="page-actions">
    <Button icon={Add} on:click={() => openChannel(null)}>{t('niches.newChannel')}</Button>
  </div>
</div>

<div aria-live="polite">
  {#if form?.ok}<InlineNotification kind="success" lowContrast hideCloseButton title={form.ok} />{/if}
  {#if form?.error}<InlineNotification kind="error" lowContrast hideCloseButton role="alert" title={form.error} />{/if}
</div>

<!-- ───────────── channels ───────────── -->
{#if data.channels.length === 0}
  <EmptyState titleText={t('niches.emptyChannelsTitle')} subtitleText={t('niches.emptyChannelsBody')}>
    <Button icon={Add} on:click={() => openChannel(null)}>{t('niches.firstChannel')}</Button>
  </EmptyState>
{:else}
  <ul class="channels" aria-label={t('niches.channelsLabel')}>
    {#each data.channels as channel (channel.id)}
      {@const current = selected?.id === channel.id}
      <li class="channel" class:current>
        <Tile class="channel-tile">
          <div class="channel-head">
            {#if channel.logo_path}<img class="channel-logo" src="/files/{channel.logo_path}" alt="" />{/if}
            <div class="channel-title">
              <h2><a href={link(current ? null : channel.id)} aria-current={current ? 'true' : undefined}>{channel.name}</a></h2>
              {#if channel.handle}<span class="mono faint">{channel.handle}</span>{/if}
            </div>
            <Button
              kind="ghost"
              size="small"
              iconOnly
              icon={Edit}
              iconDescription={t('niches.editChannel', { name: channel.name })}
              on:click={() => openChannel(channel)}
            />
            <form
              method="POST"
              action={action('deleteChannel')}
              class="inline-form"
              use:enhance={confirmFirst(t('niches.deleteChannelConfirm', { name: channel.name }))}
            >
              <input type="hidden" name="id" value={channel.id} />
              <Button
                type="submit"
                kind="danger-ghost"
                size="small"
                iconOnly
                icon={TrashCan}
                iconDescription={t('niches.deleteChannel', { name: channel.name })}
              />
            </form>
          </div>

          <div class="platforms">
            {#each channel.platform_ids as id}
              {#if presetName(id)}<Tag type="blue" size="sm">{presetName(id)}</Tag>{/if}
            {:else}
              <Tag type="warm-gray" size="sm">{t('niches.noPlatforms')}</Tag>
            {/each}
          </div>

          {#if channel.description}
            <p class="about">{channel.description}</p>
          {:else}
            <div class="missing">
              <InlineNotification kind="warning" lowContrast hideCloseButton title={t('niches.aboutMissing')}>
                <NotificationActionButton slot="actions" on:click={() => openChannel(channel)}>
                  {t('niches.editChannel', { name: channel.name })}
                </NotificationActionButton>
              </InlineNotification>
            </div>
          {/if}
          {#if channel.audience}
            <p class="audience small mute"><UserMultiple /> <span>{channel.audience}</span></p>
          {/if}

          <div class="channel-foot">
            <a class="small mute" href={link(channel.id)}>
              {t('niches.stats', { topics: channel.topic_count, inbox: channel.inbox_count, videos: channel.video_count })}
            </a>
            <span class="spacer"></span>
            <Button kind="ghost" size="small" icon={Video} href={videoLink({ nicheId: channel.id })}>{t('niches.createVideo')}</Button>
          </div>
        </Tile>
      </li>
    {/each}
  </ul>
{/if}

<!-- ───────────── topics ───────────── -->
<section class="section" aria-labelledby="topics-heading">
  <div class="section-head">
    <h2 id="topics-heading">
      {selected
        ? t('niches.topicsFor', { name: selected.name })
        : data.scope === 'none'
          ? t('niches.topicsUnassigned')
          : t('niches.topicsTitle')}
    </h2>
    <nav class="scope" aria-label={t('niches.scopeLabel')}>
      <Button
        size="small"
        kind={data.scope === null ? 'tertiary' : 'ghost'}
        href={link(null)}
        aria-current={data.scope === null ? 'page' : undefined}
      >
        {t('niches.filter.all')}
      </Button>
      <Button
        size="small"
        kind={data.scope === 'none' ? 'tertiary' : 'ghost'}
        href={link('none')}
        aria-current={data.scope === 'none' ? 'page' : undefined}
      >
        {t('niches.filter.none', { n: data.unassigned })}
      </Button>
    </nav>
  </div>

  <Tile class="add-tile">
    <form class="add-topics" method="POST" action={action('addTopics')} use:enhance>
      <TextArea
        id="topics"
        name="topics"
        rows={3}
        required
        labelText={t('niches.addTopicsLabel')}
        placeholder={t('niches.addTopicsPlaceholder')}
        helperText={t('niches.addTopicsHint')}
      />
      <div class="add-side">
        <Select id="topic-channel" name="nicheId" labelText={t('niches.addTo')} selected={selected ? String(selected.id) : ''}>
          <SelectItem value="" text={t('niches.noChannelOption')} />
          {#each data.channels as channel}<SelectItem value={String(channel.id)} text={channel.name} />{/each}
        </Select>
        <Button type="submit" icon={Add}>{t('niches.addTopics')}</Button>
      </div>
    </form>
  </Tile>

  <div class="status-tabs">
    <Tabs navigation aria-label={t('niches.statusTabsLabel')} selected={statusTab}>
      <Tab href={link(data.scope)}>{t('niches.tab.all')} <span class="mute">({totalInScope})</span></Tab>
      {#each STATUSES as key}
        <Tab href={link(data.scope, key)}>
          {t(`niches.status.${key}` as MessageKey)} <span class="mute">({data.statusCounts[key] ?? 0})</span>
        </Tab>
      {/each}
    </Tabs>
  </div>

  {#if classifiedElsewhere}<div class="classified-elsewhere">{@render verdict(classifiedElsewhere, true)}</div>{/if}

  {#if data.topics.length === 0}
    {#if data.status}
      <EmptyState titleText={t('niches.emptyFilteredTitle')} subtitleText={t('niches.emptyFilteredBody')}>
        <Button kind="ghost" href={link(data.scope)}>{t('niches.tab.all')}</Button>
      </EmptyState>
    {:else}
      <EmptyState titleText={t('niches.emptyTopicsTitle')} subtitleText={t('niches.emptyTopicsBody')} />
    {/if}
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
              {#if topic.classifier}
                <span>
                  {t('niches.confidence', { pct: Math.round(Number(topic.confidence ?? 0) * 100), classifier: topic.classifier })}
                </span>
              {/if}
            </p>
            {#if topic.reason}<p class="small mute reason">{topic.reason}</p>{/if}
            {#if topic.source_url}
              <p class="small"><a href={topic.source_url} target="_blank" rel="noreferrer">{t('niches.sourceVideo')}</a></p>
            {/if}

            {#if classified?.id === topic.id}{@render verdict(classified)}{/if}
          </div>

          <div class="topic-controls">
            <form method="POST" action={action('move')} use:enhance={keep}>
              <input type="hidden" name="id" value={topic.id} />
              <Select
                size="sm"
                name="nicheId"
                hideLabel
                labelText={t('niches.channelLabel', { topic: topic.topic })}
                selected={topic.niche_id ? String(topic.niche_id) : ''}
                on:change={submitOnChange}
              >
                <SelectItem value="" text={t('niches.noChannelOption')} />
                {#each data.channels as channel}<SelectItem value={String(channel.id)} text={channel.name} />{/each}
              </Select>
            </form>
            <form method="POST" action={action('status')} use:enhance={keep}>
              <input type="hidden" name="id" value={topic.id} />
              <Select
                size="sm"
                name="status"
                hideLabel
                labelText={t('niches.statusLabel', { topic: topic.topic })}
                selected={topic.status}
                on:change={submitOnChange}
              >
                {#each STATUSES as key}<SelectItem value={key} text={t(`niches.status.${key}` as MessageKey)} />{/each}
              </Select>
            </form>
            <form method="POST" action={action('classify')} use:enhance={classify(topic.id)}>
              <input type="hidden" name="id" value={topic.id} />
              <Button
                type="submit"
                kind="ghost"
                size="small"
                icon={MagicWand}
                disabled={classifying !== null}
                aria-busy={classifying === topic.id}
              >
                {classifying === topic.id ? t('niches.classifying') : t('niches.classify')}
              </Button>
            </form>
            <Button
              kind="secondary"
              size="small"
              icon={Video}
              href={videoLink({
                topic: topic.topic,
                brief: topic.brief ?? '',
                duration: topic.duration_s ?? '',
                topicId: topic.id,
                nicheId: topic.niche_id
              })}
            >
              {t('niches.createVideo')}
            </Button>
            <form
              method="POST"
              action={action('deleteTopic')}
              use:enhance={confirmFirst(t('niches.deleteTopicConfirm', { topic: topic.topic }))}
            >
              <input type="hidden" name="id" value={topic.id} />
              <Button
                type="submit"
                kind="danger-ghost"
                size="small"
                iconOnly
                icon={TrashCan}
                iconDescription={t('niches.deleteTopic', { topic: topic.topic })}
              />
            </form>
          </div>
        </li>
      {/each}
    </ul>
  {/if}
</section>

<!-- ───────────── channel dialog ───────────── -->
<Modal
  bind:open={dialogOpen}
  modalHeading={editing ? t('niches.dialog.editTitle') : t('niches.dialog.createTitle')}
  iconDescription={t('niches.dialog.close')}
  primaryButtonText={editing ? t('niches.save') : t('niches.create')}
  secondaryButtonText={t('common.cancel')}
  hasForm
  hasScrollingContent
  formId="channel-form"
  selectorPrimaryFocus="#channel-name"
  on:click:button--secondary={() => (dialogOpen = false)}
>
  {#key dialogKey}
    <form
      id="channel-form"
      method="POST"
      enctype="multipart/form-data"
      action={action(editing ? 'updateChannel' : 'createChannel')}
      use:enhance={saveChannel}
    >
      {#if dialogError}<InlineNotification kind="error" lowContrast hideCloseButton role="alert" title={dialogError} />{/if}
      {#if editing}<input type="hidden" name="id" value={editing.id} />{/if}
      <div class="form-grid">
        <div>
          <TextInput
            id="channel-name"
            name="name"
            required
            minlength={2}
            maxlength={60}
            autocomplete="off"
            value={editing?.name ?? ''}
            labelText={t('niches.field.name')}
            placeholder={t('niches.field.namePlaceholder')}
          />
        </div>
        <div>
          <TextInput
            id="channel-handle"
            name="handle"
            maxlength={31}
            autocomplete="off"
            spellcheck="false"
            value={editing?.handle ?? ''}
            labelText={t('niches.field.handle')}
            placeholder={t('niches.field.handlePlaceholder')}
            helperText={t('niches.field.handleHint')}
          />
        </div>
        <div class="full">
          <FormGroup legendText={t('niches.field.platforms')} noMargin>
            <div class="platform-choices">
              {#each data.presets as preset}
                <Checkbox
                  name="platforms"
                  value={String(preset.id)}
                  checked={editing?.platform_ids.includes(preset.id) ?? false}
                  labelText={preset.name}
                />
              {/each}
            </div>
            <p class="small mute" style="margin:4px 0 0">{t('niches.field.platformsHint')}</p>
          </FormGroup>
        </div>
        <div class="full">
          <Select
            id="channel-character"
            name="characterId"
            labelText={t('niches.field.character')}
            selected={String(editing?.default_character_id ?? '')}
          >
            <SelectItem value="" text={t('videoNew.characterNone')} />
            {#each data.characters as character (character.id)}
              <SelectItem value={String(character.id)} text={character.name} />
            {/each}
          </Select>
        </div>
        <div class="full">
          <Checkbox
            name="illustrationOnly"
            checked={editing?.illustration_only ?? false}
            labelText={t('niches.field.illustrationOnly')}
            helperText={t('niches.field.illustrationOnlyHint')}
          />
        </div>
        <div class="full">
          <TextArea
            id="channel-about"
            name="description"
            rows={4}
            required
            minlength={20}
            maxlength={600}
            bind:value={aboutDraft}
            labelText={t('niches.field.about')}
            placeholder={t('niches.field.aboutPlaceholder')}
            helperText={t('niches.field.aboutHint', { n: aboutDraft.length })}
          />
        </div>
        <div class="full">
          <TextInput
            id="channel-audience"
            name="audience"
            maxlength={200}
            value={editing?.audience ?? ''}
            labelText={t('niches.field.audience')}
            placeholder={t('niches.field.audiencePlaceholder')}
          />
        </div>
        <div class="full">
          <div class="logo-row">
            {#if editing?.logo_path}<img class="logo-preview" src="/files/{editing.logo_path}" alt={t('niches.field.currentLogo')} />{/if}
            <FileUploader
              id="channel-logo"
              name="logo"
              accept={['image/png', 'image/jpeg', 'image/webp']}
              status="edit"
              kind="tertiary"
              size="small"
              labelTitle={t('niches.field.logo')}
              labelDescription={t('niches.field.logoHint')}
              buttonLabel={t('niches.field.chooseLogo')}
            />
          </div>
          {#if editing?.logo_path}
            <Checkbox name="removeLogo" labelText={t('niches.field.removeLogo')} />
          {/if}
        </div>
      </div>
    </form>
  {/key}
</Modal>

<style>
  .channels {
    list-style: none;
    margin: 0;
    padding: 0;
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(290px, 1fr));
    gap: 12px;
  }
  .channel {
    display: flex;
    min-width: 0;
  }
  .channel :global(.channel-tile) {
    flex: 1;
    min-width: 0;
    display: flex;
    flex-direction: column;
    padding: 0;
    border-top: 3px solid var(--cds-border-subtle-01, #e0e0e0);
  }
  .channel.current :global(.channel-tile) {
    border-top-color: var(--cds-interactive, #0f62fe);
    box-shadow: inset 0 0 0 1px var(--cds-interactive, #0f62fe);
  }
  .channel-head {
    display: flex;
    align-items: flex-start;
    gap: 4px;
    padding: 12px 8px 0 16px;
  }
  .channel-logo {
    width: 40px;
    height: 40px;
    flex: 0 0 40px;
    object-fit: contain;
    margin: 2px 8px 0 0;
    background: var(--cds-background, #f4f4f4);
    border: 1px solid var(--cds-border-subtle-01, #e0e0e0);
  }
  .logo-row {
    display: flex;
    gap: 12px;
    align-items: flex-start;
  }
  .logo-preview {
    width: 56px;
    height: 56px;
    flex: 0 0 56px;
    object-fit: contain;
    background: var(--cds-background, #f4f4f4);
    border: 1px solid var(--cds-border-subtle-01, #e0e0e0);
    margin-top: 24px;
  }
  .channel-title {
    flex: 1;
    min-width: 0;
    padding-top: 4px;
  }
  .channel-title h2 {
    font-size: 15px;
    line-height: 20px;
    overflow-wrap: anywhere;
  }
  .channel-title h2 a {
    color: var(--cds-text-primary, #161616);
  }
  .channel-title h2 a:hover {
    color: var(--cds-link-primary, #0f62fe);
  }
  .platforms {
    display: flex;
    flex-wrap: wrap;
    gap: 2px;
    padding: 8px 16px 0;
  }
  .about {
    margin: 10px 16px 0;
    color: var(--cds-text-secondary, #525252);
    font-size: 13px;
    line-height: 19px;
    display: -webkit-box;
    -webkit-line-clamp: 3;
    line-clamp: 3;
    -webkit-box-orient: vertical;
    overflow: hidden;
  }
  .missing {
    margin: 6px 16px 0;
  }
  .missing :global(.bx--inline-notification) {
    margin: 0;
    max-width: none;
  }
  .audience {
    margin: 8px 16px 0;
    display: flex;
    gap: 6px;
    align-items: flex-start;
  }
  .channel-foot {
    margin-top: auto;
    display: flex;
    align-items: center;
    gap: 8px;
    flex-wrap: wrap;
    padding: 6px 8px 6px 16px;
    border-top: 1px solid var(--cds-border-subtle-01, #e0e0e0);
    margin-top: 14px;
  }

  .scope {
    margin-left: auto;
    display: flex;
    gap: 4px;
    flex-wrap: wrap;
  }

  :global(.add-tile) {
    margin-bottom: 16px;
  }
  .add-topics {
    display: grid;
    grid-template-columns: minmax(0, 1fr) 240px;
    gap: 16px;
  }
  .add-side {
    display: flex;
    flex-direction: column;
    gap: 12px;
    justify-content: flex-start;
  }
  .add-side :global(.bx--btn) {
    width: 100%;
    max-width: none;
  }

  .platform-choices {
    display: flex;
    flex-wrap: wrap;
    gap: 0 24px;
  }

  .topics {
    list-style: none;
    margin: 0;
    padding: 0;
    background: var(--cds-layer-01, #fff);
    border: 1px solid var(--cds-border-subtle-01, #e0e0e0);
  }
  .topic {
    display: grid;
    grid-template-columns: minmax(0, 1fr) minmax(260px, 420px);
    gap: 8px 16px;
    padding: 14px 16px;
    border-bottom: 1px solid var(--cds-border-subtle-01, #e0e0e0);
  }
  .topic:last-child {
    border-bottom: 0;
  }
  .topic:hover {
    background: #fafafa;
  }
  .topic-text {
    margin: 0;
    font-size: 14px;
    line-height: 20px;
    overflow-wrap: anywhere;
  }
  .topic-meta {
    margin: 4px 0 0;
    display: flex;
    flex-wrap: wrap;
    gap: 4px 12px;
  }
  .reason {
    margin: 6px 0 0;
  }
  .status-tabs {
    margin-bottom: 12px;
  }
  .classified-elsewhere {
    margin-bottom: 12px;
  }
  .verdict {
    margin: 0;
    align-items: baseline;
    display: flex;
    gap: 8px;
    flex-wrap: wrap;
  }
  .topic-controls {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: flex-end;
    gap: 8px;
    align-self: start;
  }
  .topic-controls :global(.bx--select) {
    max-width: 190px;
  }

  @media (max-width: 820px) {
    .add-topics {
      grid-template-columns: 1fr;
    }
    .topic {
      grid-template-columns: 1fr;
    }
    .topic-controls {
      justify-content: flex-start;
    }
    .scope {
      margin-left: 0;
    }
  }
</style>
