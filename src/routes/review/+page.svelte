<script lang="ts">
  import { Accordion, AccordionItem, Button, EmptyState, InlineNotification, Tag, TextArea, Tile } from 'carbon-components-svelte';
  import { CheckmarkFilled, Renew, Video } from 'carbon-icons-svelte';
  import { fmtDate, truncate } from '#lib/format.js';
  import { useT } from '#lib/i18n/context.ts';

  let { data, form } = $props();
  const t = useT();
</script>

<svelte:head>
  <title>{t('review.pageTitle')}</title>
</svelte:head>

<div class="page-head">
  <div class="titles">
    <h1>{t('review.title')}</h1>
    <p class="sub">{t('review.sub')}</p>
  </div>
  <div class="page-actions"><Tag type="teal">{t('review.readyCount', { n: data.videos.length })}</Tag></div>
</div>

{#if form?.ok}<InlineNotification kind="success" lowContrast hideCloseButton title={form.ok} />{/if}
{#if form?.error}<InlineNotification kind="error" lowContrast hideCloseButton role="alert" title={form.error} />{/if}

{#if data.videos.length === 0}
  <EmptyState titleText={t('review.emptyTitle')} subtitleText={t('review.emptyBody')}>
    <Button kind="ghost" href="/videos">{t('review.openVideos')}</Button>
  </EmptyState>
{:else}
  <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(320px,1fr));gap:16px">
    {#each data.videos as video}
      <article>
        <Tile class="review-tile">
          <a href="/videos/{video.id}" style="display:block;background:#161616">
            {#if video.poster_path}
              <img
                class="video-still"
                style="border:0;aspect-ratio:9/16;object-fit:cover;max-height:360px"
                src="/files/{video.poster_path}"
                alt={t('review.posterAlt', { title: video.title })}
              />
            {:else}
              <div style="aspect-ratio:9/16;max-height:360px;display:grid;place-items:center;color:#8d8d8d"><Video size={32} /></div>
            {/if}
          </a>
          <div class="review-body">
            <h2 style="font-size:15px"><a href="/videos/{video.id}">{truncate(video.title, 64)}</a></h2>
            <p class="mute small" style="margin:4px 0 10px">
              {video.style_name} <span class="mono">v{video.style_version_no}</span> · {video.width}×{video.height} ·
              {video.settings.duration_s ?? '—'} s · {fmtDate(video.created_at, data.locale)}
            </p>
            <div class="row" style="gap:8px">
              <form method="POST" action="?/approve">
                <input type="hidden" name="id" value={video.id} />
                <Button type="submit" size="small" icon={CheckmarkFilled}>{t('review.approve')}</Button>
              </form>
              <Button kind="ghost" size="small" href="/videos/{video.id}">{t('review.open')}</Button>
            </div>
            <Accordion size="sm" class="review-revision">
              <AccordionItem title={t('review.requestRevision')}>
                <form method="POST" action="?/requestChanges">
                  <input type="hidden" name="id" value={video.id} />
                  <TextArea
                    id="note-{video.id}"
                    name="note"
                    required
                    labelText={t('review.note')}
                    placeholder={t('review.notePlaceholder')}
                  />
                  <p style="margin:8px 0 0">
                    <Button type="submit" kind="ghost" size="small" icon={Renew}>{t('review.requestAgain')}</Button>
                  </p>
                </form>
              </AccordionItem>
            </Accordion>
          </div>
        </Tile>
      </article>
    {/each}
  </div>
{/if}

<style>
  article :global(.review-tile) {
    padding: 0;
    height: 100%;
  }
  .review-body {
    padding: 16px;
  }
  .review-body :global(.review-revision) {
    margin-top: 10px;
  }
</style>
