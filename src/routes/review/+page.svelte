<script lang="ts">
  import Icon from '#lib/components/Icon.svelte';
  import { fmtDate, truncate } from '#lib/format.js';
  import { useT } from '#lib/i18n/context.ts';

  let { data, form } = $props();
  const t = useT();
</script>

<svelte:head><title>{t('review.pageTitle')}</title></svelte:head>

<div class="page-head">
  <div class="titles">
    <h1>{t('review.title')}</h1>
    <p class="sub">{t('review.sub')}</p>
  </div>
  <div class="page-actions"><span class="tag teal">{t('review.readyCount', { n: data.videos.length })}</span></div>
</div>

{#if form?.ok}<div class="banner ok" role="status"><Icon name="checkmark--filled" /><div class="banner-body">{form.ok}</div></div>{/if}
{#if form?.error}<div class="banner error" role="alert"><Icon name="warning--filled" /><div class="banner-body">{form.error}</div></div>{/if}

{#if data.videos.length === 0}
  <div class="empty">
    <h3>{t('review.emptyTitle')}</h3>
    <p>{t('review.emptyBody')}</p>
    <a class="btn ghost" href="/videos">{t('review.openVideos')}</a>
  </div>
{:else}
  <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(320px,1fr));gap:16px">
    {#each data.videos as video}
      <article class="panel">
        <a href="/videos/{video.id}" style="display:block;background:#161616">
          {#if video.poster_path}
            <img class="video-still" style="border:0;aspect-ratio:9/16;object-fit:cover;max-height:360px" src="/files/{video.poster_path}" alt={t('review.posterAlt', { title: video.title })} />
          {:else}
            <div style="aspect-ratio:9/16;max-height:360px;display:grid;place-items:center;color:#8d8d8d"><Icon name="video" size={32} /></div>
          {/if}
        </a>
        <div class="panel-body">
          <h2 style="font-size:15px"><a href="/videos/{video.id}">{truncate(video.title, 64)}</a></h2>
          <p class="mute small" style="margin:4px 0 10px">
            {video.style_name} <span class="mono">v{video.style_version_no}</span> · {video.width}×{video.height} · {video.settings.duration_s ?? '—'} s · {fmtDate(video.created_at, data.locale)}
          </p>
          <div class="btn-row">
            <form method="POST" action="?/approve">
              <input type="hidden" name="id" value={video.id} />
              <button class="btn sm"><Icon name="checkmark--filled" /> {t('review.approve')}</button>
            </form>
            <a class="btn ghost sm" href="/videos/{video.id}">{t('review.open')}</a>
          </div>
          <details style="margin-top:10px">
            <summary class="mute small" style="cursor:pointer">{t('review.requestRevision')}</summary>
            <form method="POST" action="?/requestChanges" style="margin-top:8px">
              <input type="hidden" name="id" value={video.id} />
              <div class="field">
                <label for="note-{video.id}">{t('review.note')}</label>
                <textarea id="note-{video.id}" name="note" required placeholder={t('review.notePlaceholder')}></textarea>
              </div>
              <p style="margin:8px 0 0"><button class="btn ghost sm"><Icon name="renew" /> {t('review.requestAgain')}</button></p>
            </form>
          </details>
        </div>
      </article>
    {/each}
  </div>
{/if}
