<script lang="ts">
  import Icon from '#lib/components/Icon.svelte';
  import { fmtDate, truncate } from '#lib/format.js';

  let { data, form } = $props();
</script>

<svelte:head><title>Tinjauan · Afuy Webkit</title></svelte:head>

<div class="page-head">
  <div class="titles">
    <h1>Antrean tinjauan</h1>
    <p class="sub">Draf selalu butuh tinjauan manusia. Setujui, minta ulang dengan catatan, atau kirim ke arsip.</p>
  </div>
  <div class="page-actions"><span class="tag teal">{data.videos.length} video siap</span></div>
</div>

{#if form?.ok}<div class="banner ok" role="status"><Icon name="checkmark--filled" /><div class="banner-body">{form.ok}</div></div>{/if}
{#if form?.error}<div class="banner error" role="alert"><Icon name="warning--filled" /><div class="banner-body">{form.error}</div></div>{/if}

{#if data.videos.length === 0}
  <div class="empty">
    <h3>Tidak ada video menunggu tinjauan</h3>
    <p>Video muncul di sini setelah render dan mux selesai.</p>
    <a class="btn ghost" href="/videos">Buka pustaka video</a>
  </div>
{:else}
  <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(320px,1fr));gap:16px">
    {#each data.videos as video}
      <article class="panel">
        <a href="/videos/{video.id}" style="display:block;background:#161616">
          {#if video.poster_path}
            <img class="video-still" style="border:0;aspect-ratio:9/16;object-fit:cover;max-height:360px" src="/files/{video.poster_path}" alt="Poster {video.title}" />
          {:else}
            <div style="aspect-ratio:9/16;max-height:360px;display:grid;place-items:center;color:#8d8d8d"><Icon name="video" size={32} /></div>
          {/if}
        </a>
        <div class="panel-body">
          <h2 style="font-size:15px"><a href="/videos/{video.id}">{truncate(video.title, 64)}</a></h2>
          <p class="mute small" style="margin:4px 0 10px">
            {video.style_name} <span class="mono">v{video.style_version_no}</span> · {video.width}×{video.height} · {video.settings.duration_s ?? '—'} s · {fmtDate(video.created_at)}
          </p>
          <div class="btn-row">
            <form method="POST" action="?/approve">
              <input type="hidden" name="id" value={video.id} />
              <button class="btn sm"><Icon name="checkmark--filled" /> Setujui</button>
            </form>
            <a class="btn ghost sm" href="/videos/{video.id}">Buka</a>
          </div>
          <details style="margin-top:10px">
            <summary class="mute small" style="cursor:pointer">Minta revisi</summary>
            <form method="POST" action="?/requestChanges" style="margin-top:8px">
              <input type="hidden" name="id" value={video.id} />
              <div class="field">
                <label for="note-{video.id}">Catatan</label>
                <textarea id="note-{video.id}" name="note" required placeholder="Apa yang harus diubah?"></textarea>
              </div>
              <p style="margin:8px 0 0"><button class="btn ghost sm"><Icon name="renew" /> Minta ulang</button></p>
            </form>
          </details>
        </div>
      </article>
    {/each}
  </div>
{/if}
