<script lang="ts">
  import { untrack } from 'svelte';
  import Icon from '#lib/components/Icon.svelte';
  import { useT } from '#lib/i18n/context.ts';

  let { data, form } = $props();
  const t = useT();
  const analysis = $derived(form?.analysis ?? null);
  const saved = $derived(form?.saved ?? null);
  let busy = $state(false);
  let linkText = $state(untrack(() => data.prefill.link));
</script>

<svelte:head><title>{t('links.pageTitle')}</title></svelte:head>

<div class="breadcrumb"><a href="/videos">{t('nav.create')}</a><span class="crumb-sep">/</span><span>{t('nav.create.link')}</span></div>
<div class="page-head">
  <div class="titles">
    <h1>{t('links.title')}</h1>
    <p class="sub">{t('links.sub')}</p>
  </div>
</div>

{#if form?.ok}
  <div class="banner ok" role="status">
    <Icon name="checkmark--filled" />
    <div class="banner-body">
      {form.ok}
      {#if saved}<a href="/niches?channel=none">{t('links.openInbox')}</a>{/if}
    </div>
  </div>
{/if}
{#if form?.error}<div class="banner error" role="alert"><Icon name="warning--filled" /><div class="banner-body">{form.error}</div></div>{/if}

<form method="POST" action="?/analyze" class="card" onsubmit={() => (busy = true)}>
  <div class="field-row">
    <div class="field" style="flex:1 1 360px">
      <label for="url">{t('links.urlLabel')}</label>
      <input id="url" name="url" type="url" required bind:value={linkText} placeholder={t('links.urlPlaceholder')} aria-describedby="url-hint" />
      <span class="hint" id="url-hint">{t('links.urlHint')}</span>
    </div>
    <button class="btn" disabled={busy}><Icon name="magic-wand" /> {busy ? t('links.reading') : t('links.read')}</button>
  </div>
</form>

{#if analysis}
  <div class="panel" style="margin-top:16px">
    <div class="panel-head">
      <h2>{t('links.referenceTitle')}</h2>
      <span class="tag blue">{analysis.digest.platform === 'youtube' ? 'YouTube' : 'TikTok'}</span>
      <span class="mute small">{analysis.digest.via === 'serpapi' ? t('links.viaSerpapi') : t('links.viaPage')}</span>
      <span class="spacer"></span>
      <a class="btn ghost xs" href={analysis.digest.url} target="_blank" rel="noreferrer"><Icon name="view" size={16} /> {t('links.openVideo')}</a>
    </div>
    <div class="panel-body">
      <table class="kv">
        <tbody>
          {#if analysis.digest.author}<tr><th>{t('links.author')}</th><td>@{analysis.digest.author}</td></tr>{/if}
          {#if analysis.digest.music}<tr><th>{t('links.music')}</th><td>{analysis.digest.music.title}{#if analysis.digest.music.author} — {analysis.digest.music.author}{/if}</td></tr>{/if}
          {#if analysis.digest.title}<tr><th>{t('links.referenceTitle')}</th><td>{analysis.digest.title}</td></tr>{/if}
          {#if analysis.digest.caption}<tr><th>{t('links.caption')}</th><td style="white-space:pre-wrap">{analysis.digest.caption}</td></tr>{/if}
          {#if analysis.digest.hashtags.length}<tr><th>{t('links.hashtags')}</th><td>{analysis.digest.hashtags.map((tag) => `#${tag}`).join(' ')}</td></tr>{/if}
        </tbody>
      </table>
    </div>
  </div>

  <form method="POST" action="?/saveInbox" class="panel" style="margin-top:16px">
    <div class="panel-head"><h2>{t('links.draftTitle')}</h2><span class="mute small">{t('links.draftHint')}</span></div>
    <div class="panel-body">
      <input type="hidden" name="url" value={analysis.digest.url} />
      <input type="hidden" name="classifier" value={analysis.classifier} />
      <input type="hidden" name="confidence" value={analysis.confidence} />
      <input type="hidden" name="reason" value={analysis.reason ?? ''} />
      <div class="form-grid">
        <div class="field full">
          <label for="draft-title">{t('videoNew.titleLabel')}</label>
          <input id="draft-title" name="title" type="text" required minlength="3" maxlength="120" value={analysis.title} />
        </div>
        <div class="field full">
          <label for="draft-brief">{t('videoNew.briefLabel')}</label>
          <textarea id="draft-brief" name="brief" required minlength="10" style="min-height:140px">{analysis.brief}</textarea>
        </div>
        <div class="field">
          <label for="draft-niche">{t('videoNew.niche')}</label>
          <select id="draft-niche" name="nicheId">
            <option value="">{t('videoNew.nicheAuto')}</option>
            {#each data.channels as channel}
              <option value={String(channel.id)} selected={channel.id === analysis.nicheId}>{channel.name}</option>
            {/each}
          </select>
          {#if analysis.channelName && analysis.nicheId}
            <span class="hint">{t('links.pickedChannel', { channel: analysis.channelName, pct: Math.round(analysis.confidence * 100) })}</span>
          {:else if analysis.suggestedChannel}
            <span class="hint">{t('videoNew.newNicheHint', { name: analysis.suggestedChannel })} <a href="/niches">{t('videoNew.openChannels')}</a></span>
          {/if}
          {#if analysis.reason}<span class="hint">{analysis.reason}</span>{/if}
        </div>
        <div class="field">
          <label for="draft-duration">{t('videoNew.duration')}</label>
          <input id="draft-duration" name="duration" type="number" min="5" max="600" value={analysis.duration} required />
        </div>
      </div>
      <div class="btn-row" style="margin-top:16px">
        <button class="btn"><Icon name="archive" /> {t('links.saveInbox')}</button>
        <button class="btn secondary" formaction="?/createVideo"><Icon name="video" /> {t('links.createVideo')}</button>
      </div>
    </div>
  </form>
{/if}
