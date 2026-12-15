<script lang="ts">
  import '@fontsource/ibm-plex-sans/400.css';
  import '@fontsource/ibm-plex-sans/500.css';
  import '@fontsource/ibm-plex-sans/600.css';
  import '@fontsource/ibm-plex-mono/400.css';
  import '../app.css';
  import { page } from '$app/state';
  import Icon from '#lib/components/Icon.svelte';

  let { data, children } = $props();
  let navOpen = $state(false);

  type NavItem = { href: string; label: string };
  type NavLink = {
    href: string;
    label: string;
    icon: string;
    exact?: boolean;
    badge?: 'reviewCount' | 'runningJobs';
    prefix?: string;
    items?: NavItem[];
  };
  // Settings is a section with its own pages; they live under it in the sidebar
  // instead of a tab bar inside the page.
  const SETTINGS_ITEMS: NavItem[] = [
    { href: '/settings/providers', label: 'Providers' },
    { href: '/settings/routes', label: 'Routes' },
    { href: '/settings/presets', label: 'Presets' },
    { href: '/settings/studio', label: 'Studio' },
    { href: '/settings/runtime', label: 'Runtime' },
    { href: '/settings/storage', label: 'Storage' }
  ];
  const links: NavLink[] = [
    { href: '/', label: 'Beranda', icon: 'dashboard', exact: true },
    { href: '/videos', label: 'Video', icon: 'video' },
    { href: '/review', label: 'Tinjauan', icon: 'checkmark--filled', badge: 'reviewCount' },
    { href: '/styles', label: 'Style', icon: 'catalog' },
    { href: '/niches', label: 'Niche', icon: 'folder--open' },
    { href: '/jobs', label: 'Job', icon: 'task', badge: 'runningJobs' },
    { href: '/settings/providers', label: 'Pengaturan', icon: 'settings', prefix: '/settings', items: SETTINGS_ITEMS }
  ];

  const isActive = (href: string, exact = false, prefix = href) => {
    const path = page.url.pathname;
    if (exact) return path === href;
    return path === prefix || path.startsWith(`${prefix}/`);
  };
  const badgeFor = (key?: NavLink['badge']) => (key === 'reviewCount' ? data.reviewCount : key === 'runningJobs' ? data.runningJobs : 0);
</script>

<svelte:window onkeydown={(e) => { if (e.key === 'Escape') navOpen = false; }} />

{#if data.user}
  {#if navOpen}
    <button class="menu-btn" style="left:auto;right:12px;top:12px" aria-label="Tutup menu" onclick={() => (navOpen = false)}>
      <Icon name="close" />
    </button>
  {:else}
    <button class="menu-btn" aria-label="Buka menu" aria-expanded={false} onclick={() => (navOpen = true)}>
      <Icon name="dashboard" />
    </button>
  {/if}

  <div class="app" class:nav-open={navOpen}>
    <aside class="sidebar" aria-label="Navigasi utama">
      <div class="brand">
        <span class="brand-mark" aria-hidden="true">AW</span>
        <span>
          <span class="brand-name">Afuy Webkit</span>
          <span class="brand-sub">Local short studio</span>
        </span>
      </div>
      <nav class="nav">
        {#each links as link}
          <a
            href={link.href}
            class="nav-item"
            class:active={isActive(link.href, 'exact' in link && link.exact)}
            aria-current={isActive(link.href, 'exact' in link && link.exact) ? 'page' : undefined}
            onclick={() => (navOpen = false)}
          >
            <Icon name={link.icon} size={16} />
            <span>{link.label}</span>
            {#if 'badge' in link && badgeFor(link.badge) > 0}
              <span class="nav-count">{badgeFor(link.badge)}</span>
            {/if}
          </a>
          {#if link.items && isActive(link.href, false, link.prefix)}
            <div class="nav-sub">
              {#each link.items as item}
                <a
                  href={item.href}
                  class="nav-item sub"
                  class:active={page.url.pathname === item.href}
                  aria-current={page.url.pathname === item.href ? 'page' : undefined}
                  onclick={() => (navOpen = false)}
                >{item.label}</a>
              {/each}
            </div>
          {/if}
        {/each}
      </nav>
      <div class="sidebar-foot">
        <div class="user-row">
          <Icon name="user--avatar" size={16} />
          <span class="name">{data.user.username}</span>
          <span class="spacer"></span>
          <form method="POST" action="/logout" class="inline-form">
            <button class="logout" title="Keluar" aria-label="Keluar">
              <Icon name="logout" size={16} />
            </button>
          </form>
        </div>
        <p class="small faint" style="margin:10px 0 0">Lokal · satu pengguna · SQLite</p>
      </div>
    </aside>
    <main class="main">
      <div class="main-inner">
        {@render children()}
      </div>
    </main>
  </div>
{:else}
  {@render children()}
{/if}
