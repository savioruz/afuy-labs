<script lang="ts">
  import Icon from '#lib/components/Icon.svelte';
  import Tag from '#lib/components/Tag.svelte';
  import { fmtDate, truncate } from '#lib/format.js';

  let { data, form } = $props();
  const classified = $derived(form?.classified ?? null);
  const statusLabel: Record<string, { label: string; tone: string }> = {
    inbox: { label: 'Inbox', tone: 'gray' },
    planned: { label: 'Direncanakan', tone: 'blue' },
    used: { label: 'Sudah dipakai', tone: 'green' },
    dropped: { label: 'Dibuang', tone: 'red' }
  };
</script>

<svelte:head><title>Niche · Afuy Webkit</title></svelte:head>

<div class="page-head">
  <div class="titles">
    <h1>Niche &amp; topik</h1>
    <p class="sub">Satu niche menampung banyak topik. Topik adalah bahan satu video; agent mengklasifikasi topik ke niche dan menyiapkan judul + brief.</p>
  </div>
  <div class="page-actions">
    <span class="tag gray">{data.counts.niches} niche</span>
    <span class="tag blue">{data.counts.topics} topik</span>
    <span class="tag yellow">{data.counts.inbox} in inbox</span>
  </div>
</div>

{#if form?.ok}<div class="banner ok" role="status"><Icon name="checkmark--filled" /><div class="banner-body">{form.ok}</div></div>{/if}
{#if form?.error}<div class="banner error" role="alert"><Icon name="warning--filled" /><div class="banner-body">{form.error}</div></div>{/if}

<div style="display:grid;grid-template-columns:300px minmax(0,1fr);gap:16px" class="niche-layout">
  <aside class="stack">
    <div class="panel">
      <div class="panel-head"><h2>Niche</h2><span class="mute small">{data.counts.niches}</span></div>
      <div class="panel-body tight">
        {#if data.niches.length === 0}
          <div class="panel-body mute small">Belum ada niche. Tambahkan yang pertama di bawah.</div>
        {:else}
          <ul class="list-clean" style="padding:0 12px">
            <li style="display:block">
              <a href="/niches" class:font-bold={data.nicheId === null} style="font-size:13px">Semua topik</a>
            </li>
            {#each data.niches as niche}
              <li style="display:block">
                <a href="/niches?niche={niche.id}" style="font-size:13px" class:active={data.nicheId === niche.id}>
                  {niche.name}
                </a>
                <div class="mute small">
                  {niche.topic_count} topik{#if niche.inbox_count} · {niche.inbox_count} inbox{/if}
                  {#if niche.description} · {truncate(niche.description, 60)}{/if}
                </div>
                <form method="POST" action="?/deleteNiche" class="inline-form">
                  <input type="hidden" name="id" value={niche.id} />
                  <button class="btn ghost xs" title="Hapus niche (topik tetap ada)">Hapus</button>
                </form>
              </li>
            {/each}
          </ul>
        {/if}
      </div>
    </div>

    <details class="panel" open={data.niches.length === 0}>
      <summary style="padding:12px 16px;cursor:pointer"><b><Icon name="add" size={16} /> Niche baru</b></summary>
      <div class="panel-body" style="border-top:1px solid var(--border)">
        <form method="POST" action="?/createNiche">
          <div class="field"><label for="niche-name">Nama</label><input id="niche-name" name="name" required minlength="2" maxlength="60" placeholder="mis. Sejarah sains" /></div>
          <div class="field" style="margin-top:8px"><label for="niche-desc">Deskripsi (opsional)</label><input id="niche-desc" name="description" maxlength="300" placeholder="batas dan sudut pandang niche ini" /></div>
          <p style="margin-top:8px"><button class="btn sm">Tambah niche</button></p>
        </form>
      </div>
    </details>
  </aside>

  <div>
    <div class="panel">
      <div class="panel-head"><h2>Topik baru</h2><span class="mute small">satu baris satu topik</span></div>
      <div class="panel-body">
        <form method="POST" action="?/addTopic">
          <div class="field-row">
            <div class="field" style="flex:3 1 320px">
              <label for="topic">Topik</label>
              <input id="topic" name="topic" required minlength="3" maxlength="200" placeholder="mis. bagaimana Haliade-X dibandingkan tinggi manusia" />
            </div>
            <div class="field" style="flex:1 1 160px">
              <label for="nicheId">Niche</label>
              <select id="nicheId" name="nicheId">
                <option value="">— biar agent menentukan —</option>
                {#each data.niches as niche}<option value={niche.id} selected={data.nicheId === niche.id}>{niche.name}</option>{/each}
              </select>
            </div>
            <button class="btn sm">Tambah</button>
          </div>
        </form>
      </div>
    </div>

    {#if classified}
      <div class="banner ok" role="status" style="margin-top:16px">
        <Icon name="checkmark--filled" />
        <div class="banner-body">
          <b>Topik #{classified.id} → {classified.nicheName ?? '—'}</b>
          {#if classified.created}<span class="tag green" style="margin-left:8px">niche baru</span>{/if}
          <span class="mute small"> keyakinan {(classified.confidence * 100).toFixed(0)}% · {classified.classifier}</span>
          {#if classified.reason}<div class="small">{classified.reason}</div>{/if}
          <div class="small" style="margin-top:6px"><b>{classified.title}</b> · {classified.duration} s</div>
          <p class="small" style="margin:4px 0 0">{classified.brief}</p>
          <p style="margin:8px 0 0">
            <a class="btn sm" href="/videos/new?topic={encodeURIComponent(classified.title)}&brief={encodeURIComponent(classified.brief)}&topicId={classified.id}&nicheId={classified.nicheId ?? ''}">Buat shorts dari topik ini</a>
          </p>
        </div>
      </div>
    {/if}

    <div class="tabs" style="margin-top:16px">
      <a class="tab" class:active={!data.status} href="/niches{data.nicheId ? `?niche=${data.nicheId}` : ''}">Semua</a>
      {#each ['inbox', 'planned', 'used', 'dropped'] as key}
        <a class="tab" class:active={data.status === key} href="/niches?status={key}{data.nicheId ? `&niche=${data.nicheId}` : ''}">{statusLabel[key].label}</a>
      {/each}
    </div>

    {#if data.topics.length === 0}
      <div class="empty">
        <h3>Belum ada topik</h3>
        <p>Tambahkan topik di atas, lalu klik <b>Klasifikasi</b> supaya agent memilih niche dan menyiapkan judul + brief.</p>
      </div>
    {:else}
      <div class="table-wrap">
        <table class="data">
          <thead><tr><th>Topik</th><th>Niche</th><th>Status</th><th>Keyakinan</th><th>Video</th><th></th></tr></thead>
          <tbody>
            {#each data.topics as topic}
              <tr>
                <td>
                  <div>{topic.topic}</div>
                  {#if topic.reason}<div class="mute small">{topic.reason}</div>{/if}
                  <div class="mute small">
                    {topic.source === 'ai' ? 'AI' : 'manual'} · {fmtDate(topic.created_at)}{#if topic.classifier} · {topic.classifier}{/if}
                  </div>
                </td>
                <td class="mute">{topic.niche_name ?? '—'}</td>
                <td><span class="tag {statusLabel[topic.status]?.tone ?? 'gray'}">{statusLabel[topic.status]?.label ?? topic.status}</span></td>
                <td class="mute nowrap">{topic.confidence != null ? `${(Number(topic.confidence) * 100).toFixed(0)}%` : '—'}</td>
                <td class="mute nowrap">{topic.video_count > 0 ? topic.video_count : '—'}</td>
                <td class="actions">
                  <div class="btn-row" style="justify-content:flex-end">
                    <form method="POST" action="?/classify" class="inline-form">
                      <input type="hidden" name="id" value={topic.id} />
                      <button class="btn ghost xs"><Icon name="magic-wand" size={16} /> Klasifikasi</button>
                    </form>
                    <a class="btn ghost xs" href="/videos/new?topic={encodeURIComponent(topic.topic)}&topicId={topic.id}&nicheId={topic.niche_id ?? ''}">Buat video</a>
                    <form method="POST" action="?/deleteTopic" class="inline-form">
                      <input type="hidden" name="id" value={topic.id} />
                      <button class="btn danger xs">Hapus</button>
                    </form>
                  </div>
                </td>
              </tr>
            {/each}
          </tbody>
        </table>
      </div>
    {/if}
  </div>
</div>

<style>
  @media (max-width: 900px) { .niche-layout { grid-template-columns: 1fr !important; } }
</style>
