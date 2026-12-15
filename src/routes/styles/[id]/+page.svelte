<script lang="ts">
  import Icon from '#lib/components/Icon.svelte';
  import { fmtDate } from '#lib/format.js';

  let { data, form } = $props();
  const style = $derived(data.style);
  const active = $derived(data.active);
</script>

<svelte:head><title>{style.name} · Style · Afuy Webkit</title></svelte:head>

<div class="breadcrumb"><a href="/styles">Style</a><span class="crumb-sep">/</span><span>{style.name}</span></div>

<div class="page-head">
  <div class="titles">
    <h1>{style.name} {#if active}<span class="mute mono" style="font-size:13px">v{active.version_no}</span>{/if}</h1>
    <p class="sub">
      {style.name_cn ?? ''}{style.category ? ` · ${style.category}` : ''}{style.film ? ` · demo “${style.film}”` : ''}
    </p>
  </div>
  <div class="page-actions">
    {#if style.requires_image_gen}<span class="tag yellow">✦ butuh image generator</span>{/if}
  </div>
</div>

{#if form?.ok}<div class="banner ok" role="status"><Icon name="checkmark--filled" /><div class="banner-body">{form.ok}</div></div>{/if}
{#if form?.error}<div class="banner error" role="alert"><Icon name="warning--filled" /><div class="banner-body">{form.error}</div></div>{/if}

<div style="display:grid;grid-template-columns:minmax(0,1fr) 280px;gap:16px;margin-top:16px" class="style-layout">
  <div>
    <div class="panel">
      <div class="panel-head">
        <h2>STYLE.md</h2>
        {#if active}<span class="mute small mono">{active.content_ref}</span>{/if}
      </div>
      <div class="panel-body tight">
        {#if data.content}
          <pre class="doc" style="border:0;max-height:560px">{data.content}</pre>
        {:else}
          <div class="panel-body mute">Versi aktif tidak punya isi di disk.</div>
        {/if}
      </div>
    </div>

    <div class="panel" style="margin-top:16px">
      <div class="panel-head"><h2>Riwayat versi</h2><span class="mute small">{data.versions.length} versi</span></div>
      <div class="panel-body tight">
        <div class="table-wrap" style="border:0">
          <table class="data">
            <thead><tr><th>Versi</th><th>Catatan</th><th>Waktu</th><th>Sumber</th><th></th></tr></thead>
            <tbody>
              {#each data.versions as version}
                <tr>
                  <td class="mono nowrap">
                    v{version.version_no}
                    {#if version.id === active?.id}<span class="tag blue" style="margin-left:6px">aktif</span>{/if}
                  </td>
                  <td>{version.change_note || '—'}</td>
                  <td class="mute nowrap">{fmtDate(version.created_at)}</td>
                  <td class="mute nowrap">{version.source_version_no ? `dari v${version.source_version_no}` : '—'}</td>
                  <td class="actions">
                    <div class="btn-row" style="justify-content:flex-end">
                      {#if version.id !== active?.id}
                        <form method="POST" action="?/activate">
                          <input type="hidden" name="versionId" value={version.id} />
                          <button class="btn ghost xs">Aktifkan</button>
                        </form>
                        <form method="POST" action="?/rollback">
                          <input type="hidden" name="versionId" value={version.id} />
                          <button class="btn ghost xs">Rollback</button>
                        </form>
                      {/if}
                    </div>
                  </td>
                </tr>
              {/each}
            </tbody>
          </table>
        </div>
      </div>
    </div>

    <div class="panel" style="margin-top:16px">
      <div class="panel-head"><h2>Bandingkan versi</h2></div>
      <div class="panel-body">
        <form method="GET" class="field-row">
          <div class="field">
            <label for="a">Dari</label>
            <select id="a" name="a">
              {#each data.versions as version}<option value={version.id} selected={version.id === data.aId}>v{version.version_no} · {version.change_note || '—'}</option>{/each}
            </select>
          </div>
          <div class="field">
            <label for="b">Ke</label>
            <select id="b" name="b">
              {#each data.versions as version}<option value={version.id} selected={version.id === data.bId}>v{version.version_no} · {version.change_note || '—'}</option>{/each}
            </select>
          </div>
          <button class="btn ghost">Diff</button>
        </form>
        {#if data.diff}
          <div class="diff" style="margin-top:12px">
            {#each data.diff as row}
              <div class="diff-row {row.type}">
                <span class="n">{row.aNo ?? ''}</span>
                <span class="n">{row.bNo ?? ''}</span>
                <span class="text">{row.text}</span>
              </div>
            {/each}
          </div>
        {:else}
          <p class="mute small" style="margin:12px 0 0">Pilih dua versi yang berbeda untuk melihat diff baris.</p>
        {/if}
      </div>
    </div>

    <div class="panel" style="margin-top:16px">
      <div class="panel-head"><h2>Simpan versi baru</h2><span class="mute small">riwayat tidak pernah ditulis ulang</span></div>
      <div class="panel-body">
        <form method="POST" action="?/save">
          <div class="field">
            <label for="content">Isi STYLE.md</label>
            <textarea id="content" name="content" class="code" style="min-height:280px" spellcheck="false">{data.content}</textarea>
          </div>
          <div class="field" style="margin-top:12px">
            <label for="note">Catatan versi</label>
            <input id="note" name="note" type="text" placeholder="mis. pertegas aturan warna; tambah larangan letterbox" required />
          </div>
          <p style="margin-top:12px"><button class="btn"><Icon name="edit" /> Simpan sebagai versi baru</button></p>
        </form>
      </div>
    </div>
  </div>

  <aside>
    {#if data.hasPoster}
      <img class="poster" src="/styles/{style.id}/poster" alt="Poster demo {style.name}" style="max-width:100%;margin-bottom:12px" />
    {/if}
    <div class="card">
      <table class="kv">
      <tbody>
        <tr><th>Slug</th><td class="mono">{style.slug}</td></tr>
        <tr><th>Kategori</th><td>{style.category ?? '—'}</td></tr>
        <tr><th>Cocok untuk</th><td>{style.uses.join(', ') || '—'}</td></tr>
        <tr><th>Lisensi</th><td>{style.license ?? '—'}</td></tr>
        <tr><th>Atribusi</th><td>{style.attribution ?? '—'}</td></tr>
        <tr><th>Sumber</th><td>{#if style.source_url}<a href={style.source_url} rel="noreferrer" target="_blank">library ↗</a>{:else}—{/if}</td></tr>
        <tr><th>Sinkron terakhir</th><td>{fmtDate(style.synced_at)}</td></tr>
      </tbody>
      </table>
    </div>
    <p class="mute small" style="margin-top:12px">
      Tiga style bertanda ✦ memakai image generator; job-nya ditolak bila route image generator kosong.
    </p>
  </aside>
</div>

<style>
  @media (max-width: 900px) { .style-layout { grid-template-columns: 1fr !important; } }
</style>
