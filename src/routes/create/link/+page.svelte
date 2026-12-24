<script lang="ts">
  import { untrack } from 'svelte';
  import {
    Breadcrumb,
    BreadcrumbItem,
    Button,
    InlineNotification,
    Select,
    SelectItem,
    Tag,
    TextArea,
    TextInput,
    Tile
  } from 'carbon-components-svelte';
  import { ICONS } from '#lib/icons.js';
  import { useT } from '#lib/i18n/context.ts';

  let { data, form } = $props();
  const t = useT();
  const analysis = $derived(form?.analysis ?? null);
  const saved = $derived(form?.saved ?? null);
  let busy = $state(false);
  let linkText = $state(untrack(() => data.prefill.link));
  let nicheText = $state(untrack(() => (form?.analysis?.nicheId ? String(form.analysis.nicheId) : '')));
</script>

<svelte:head>
  <title>{t('links.pageTitle')}</title>
</svelte:head>

<div class="page-head">
  <div class="titles">
    <Breadcrumb noTrailingSlash style="margin-bottom:8px">
      <BreadcrumbItem href="/videos">{t('nav.create')}</BreadcrumbItem>
      <BreadcrumbItem isCurrentPage>{t('nav.create.link')}</BreadcrumbItem>
    </Breadcrumb>
    <h1>{t('links.title')}</h1>
    <p class="sub">{t('links.sub')}</p>
  </div>
</div>

{#if form?.ok}
  <InlineNotification kind="success" lowContrast hideCloseButton title={form.ok} style="margin-bottom:16px">
    {#if saved}<a href="/niches?channel=none">{t('links.openInbox')}</a>{/if}
  </InlineNotification>
{/if}
{#if form?.error}
  <InlineNotification kind="error" lowContrast hideCloseButton title={form.error} role="alert" style="margin-bottom:16px" />
{/if}

<form method="POST" action="?/analyze" onsubmit={() => (busy = true)} style="margin-bottom:16px">
  <Tile>
    <div class="row" style="align-items:flex-end">
      <div style="flex:1 1 360px;min-width:0">
        <TextInput
          id="url"
          name="url"
          type="url"
          required
          value={form?.url ?? linkText}
          on:input={(event) => (linkText = String(event.detail ?? ''))}
          labelText={t('links.urlLabel')}
          placeholder={t('links.urlPlaceholder')}
          helperText={t('links.urlHint')}
        />
      </div>
      <Button type="submit" disabled={busy} icon={ICONS['magic-wand']}>{busy ? t('links.reading') : t('links.read')}</Button>
    </div>
  </Tile>
</form>

{#if analysis}
  <Tile style="margin-bottom:16px">
    <div class="row" style="margin-bottom:12px">
      <h2>{t('links.referenceTitle')}</h2>
      <Tag type="blue">{analysis.digest.platform === 'youtube' ? 'YouTube' : 'TikTok'}</Tag>
      <span class="mute small">{analysis.digest.via === 'serpapi' ? t('links.viaSerpapi') : t('links.viaPage')}</span>
      <span class="spacer"></span>
      <Button kind="ghost" size="small" href={analysis.digest.url} target="_blank" rel="noreferrer" icon={ICONS.view}>
        {t('links.openVideo')}
      </Button>
    </div>
    <table class="kv">
      <tbody>
        {#if analysis.digest.author}
          <tr>
            <th>{t('links.author')}</th>
            <td>@{analysis.digest.author}</td>
          </tr>
        {/if}
        {#if analysis.digest.music}
          <tr>
            <th>{t('links.music')}</th>
            <td>{analysis.digest.music.title}{#if analysis.digest.music.author}— {analysis.digest.music.author}{/if}</td>
          </tr>
        {/if}
        {#if analysis.digest.title}
          <tr>
            <th>{t('links.referenceTitle')}</th>
            <td>{analysis.digest.title}</td>
          </tr>
        {/if}
        {#if analysis.digest.caption}
          <tr>
            <th>{t('links.caption')}</th>
            <td style="white-space:pre-wrap">{analysis.digest.caption}</td>
          </tr>
        {/if}
        {#if analysis.digest.hashtags.length}
          <tr>
            <th>{t('links.hashtags')}</th>
            <td>{analysis.digest.hashtags.map((tag) => `#${tag}`).join(' ')}</td>
          </tr>
        {/if}
      </tbody>
    </table>
  </Tile>

  <Tile>
    <div class="row" style="margin-bottom:12px">
      <h2>{t('links.draftTitle')}</h2>
      <span class="mute small">{t('links.draftHint')}</span>
    </div>
    <form method="POST" action="?/saveInbox">
      <input type="hidden" name="url" value={analysis.digest.url} />
      <input type="hidden" name="classifier" value={analysis.classifier} />
      <input type="hidden" name="confidence" value={analysis.confidence} />
      <input type="hidden" name="reason" value={analysis.reason ?? ''} />
      <div class="form-grid">
        <div class="full">
          <TextInput
            id="draft-title"
            name="title"
            type="text"
            required
            minlength={3}
            maxlength={120}
            labelText={t('videoNew.titleLabel')}
            value={analysis.title}
          />
        </div>
        <div class="full">
          <TextArea
            id="draft-brief"
            name="brief"
            required
            minlength={10}
            rows={5}
            labelText={t('videoNew.briefLabel')}
            value={analysis.brief}
          />
        </div>
        <div>
          <Select id="draft-niche" name="nicheId" labelText={t('videoNew.niche')} bind:selected={nicheText}>
            <SelectItem value="" text={t('videoNew.nicheAuto')} />
            {#each data.channels as channel}
              <SelectItem value={String(channel.id)} text={channel.name} />
            {/each}
          </Select>
          {#if analysis.channelName && analysis.nicheId}
            <p class="small mute">
              {t('links.pickedChannel', { channel: analysis.channelName, pct: Math.round(analysis.confidence * 100) })}
            </p>
          {:else if analysis.suggestedChannel}
            <p class="small mute">
              {t('videoNew.newNicheHint', { name: analysis.suggestedChannel })} <a href="/niches">{t('videoNew.openChannels')}</a>
            </p>
          {/if}
          {#if analysis.reason}<p class="small mute">{analysis.reason}</p>{/if}
        </div>
        <TextInput
          id="draft-duration"
          name="duration"
          type="number"
          min="5"
          max="600"
          required
          labelText={t('videoNew.duration')}
          value={analysis.duration}
        />
      </div>
      <div class="row" style="margin-top:16px">
        <Button type="submit" icon={ICONS.archive}>{t('links.saveInbox')}</Button>
        <Button type="submit" kind="secondary" formaction="?/createVideo" icon={ICONS.video}>{t('links.createVideo')}</Button>
      </div>
    </form>
  </Tile>
{/if}
