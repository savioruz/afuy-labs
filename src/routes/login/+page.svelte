<script lang="ts">
  import Icon from '#lib/components/Icon.svelte';

  let { data, form } = $props();
</script>

<svelte:head><title>{data.setup ? 'Buat akun' : 'Masuk'} · Afuy Webkit</title></svelte:head>

<div class="auth">
  <div class="auth-card">
    <div class="auth-brand">
      <span class="brand-mark" aria-hidden="true">AW</span>
      <div>
        <div class="brand-name">Afuy Webkit</div>
        <div class="brand-sub">Local short studio</div>
      </div>
    </div>

    {#if data.setup}
      <h1>Buat akun</h1>
      <p class="sub">Webkit ini berjalan lokal untuk satu pengguna. Akun ini mengunci akses ke studio.</p>
      <form method="POST">
        <div class="field">
          <label for="username">Nama pengguna</label>
          <input id="username" name="username" type="text" autocomplete="username" required minlength="3" value={form?.username ?? ''} />
        </div>
        <div class="field">
          <label for="password">Kata sandi</label>
          <input id="password" name="password" type="password" autocomplete="new-password" required minlength="8" />
          <span class="hint">Minimal 8 karakter.</span>
        </div>
        <div class="field">
          <label for="confirm">Ulangi kata sandi</label>
          <input id="confirm" name="confirm" type="password" autocomplete="new-password" required minlength="8" />
        </div>
        {#if form?.error}<p class="error-note">{form.error}</p>{/if}
        <button class="btn" type="submit"><Icon name="user--avatar" /> Buat akun</button>
      </form>
    {:else}
      <h1>Masuk</h1>
      <p class="sub">Studio lokal untuk memproduksi shorts dengan bundle Lemo-Opuscar.</p>
      <form method="POST">
        <div class="field">
          <label for="username">Nama pengguna</label>
          <input id="username" name="username" type="text" autocomplete="username" required value={form?.username ?? ''} />
        </div>
        <div class="field">
          <label for="password">Kata sandi</label>
          <input id="password" name="password" type="password" autocomplete="current-password" required />
        </div>
        {#if form?.error}<p class="error-note">{form.error}</p>{/if}
        <button class="btn" type="submit"><Icon name="logout" /> Masuk</button>
      </form>
    {/if}

    <p class="legal">
      Lemo-Opuscar: kode MIT, dokumen style CC BY-NC 4.0. Atribusi “Lemo-Opuscar by Lemomo (LemoLab)” dipertahankan.
      Pemakaian pribadi tidak masalah; penggunaan komersial perlu lisensi dokumen dari pemiliknya.
    </p>
  </div>
</div>
