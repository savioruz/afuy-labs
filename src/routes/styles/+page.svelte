<script lang="ts">
  import Icon from '#lib/components/Icon.svelte';
  import { truncate } from '#lib/format.js';

  let { data, form } = $props();
</script>

<svelte:head><title>Style · Afuy Webkit</title></svelte:head>

<div class="page-head">
  <div class="titles">
    <h1>Style library</h1>
    <p class="sub">
      Style adalah aset berversi. Setiap simpan membuat versi baru; job memakai versi yang di-pin saat dibuat.
      Sumber: {data.library.exists ? `library @ ${data.library.commit ?? '?'}` : 'library belum ada'}.
    </p>
  </div>
  <div class="page-actions">
    <form method="POST" action="?/sync">
      <button class="btn secondary"><Icon name="renew" /> Sinkronkan library</button>
    </form>
  </div>
</div>

{#if form?.ok}<div class="banner ok" role="status"><Icon name="checkmark--filled" /><div class="banner-body">{form.ok}</div></div>{/if}
{#if form?.error}<div class="banner error" role="alert"><Icon name="warning--filled" /><div class="banner-body">{form.error}</div></div>{/if}

<form method="GET" class="card" style="margin:16px 0">
  <div class="field-row">
    <div class="field" style="flex:2 1 260px">
      <label for="q">Cari</label>
      <input id="q" name="q" type="search" placeholder="Nama, nama Tionghoa, atau slug" value={data.q} />
    </div>
    <div class="field" style="flex:1 1 200px">
      <label for="category">Kategori</label>
      <select id="category" name="category">
        <option value="">Semua kategori</option>
        {#each data.categories as category}
          <option value={category} selected={category === data.category}>{category}</option>
        {/each}
      </select>
    </div>
    <button class="btn ghost">Terapkan</button>
    {#if data.q || data.category}<a class="mute small" href="/styles">reset</a>{/if}
  </div>
</form>

{#if data.styles.length === 0}
  <div class="empty">
    <h3>{data.total === 0 ? 'Belum ada style' : 'Tidak ada style yang cocok'}</h3>
    <p>
      {data.total === 0
        ? 'Jalankan scripts/setup.sh (atau atur LEMO_DIR), lalu klik Sinkronkan library.'
        : 'Ubah kata kunci atau kategori.'}
    </p>
    {#if data.total === 0}<form method="POST" action="?/sync"><button class="btn">Sinkronkan library</button></form>{/if}
  </div>
{:else}
  <div class="table-wrap">
    <table class="data">
      <thead>
        <tr><th>Style</th><th>Kategori</th><th>Cocok untuk</th><th>Versi</th><th></th></tr>
      </thead>
      <tbody>
        {#each data.styles as style}
          <tr>
            <td>
              <a href="/styles/{style.id}">{style.name}</a>
              {#if style.requires_image_gen}<span class="tag yellow" title="Butuh image generator">✦ image gen</span>{/if}
              <div class="mute small">
                {style.name_cn ?? style.slug}{style.film ? ` · film demo “${style.film}”` : ''}
              </div>
            </td>
            <td class="mute">{style.category ?? '—'}</td>
            <td class="mute small" style="max-width:280px">{style.uses.length ? style.uses.join(' · ') : '—'}</td>
            <td class="nowrap">
              {#if style.active_version_no}
                <span class="mono">v{style.active_version_no}</span>
                <span class="mute small">/ {style.version_count} versi</span>
              {:else}
                <span class="tag gray">tanpa versi</span>
              {/if}
            </td>
            <td class="actions"><a class="btn ghost sm" href="/styles/{style.id}">Buka</a></td>
          </tr>
        {/each}
      </tbody>
    </table>
  </div>
  <p class="mute small" style="margin-top:8px">
    {data.styles.length} dari {data.total} style. {truncate('Lemo-Opuscar by Lemomo (LemoLab) — dokumen style CC BY-NC 4.0.', 120)}
  </p>
{/if}
