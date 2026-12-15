<script lang="ts">
  import '@fontsource/ibm-plex-sans/400.css';
  import '@fontsource/ibm-plex-sans/500.css';
  import '@fontsource/ibm-plex-sans/600.css';
  import '@fontsource/ibm-plex-mono/400.css';
  import '../app.css';
  import { page } from '$app/state';
  import Icon from '#lib/components/Icon.svelte';
  import { provideI18n } from '#lib/i18n/context.ts';
  import { LOCALES, translate, translator, type MessageKey } from '#lib/i18n/index.ts';

  let { data, children } = $props();
  let navOpen = $state(false);
  const t = $derived(translator(data.locale));
  provideI18n({ get locale() { return data.locale; }, t: (key, params) => translate(data.locale, key, params) });

  type NavItem = { href: string; labelKey: MessageKey };
  type NavLink = {
    href: string;
    labelKey: MessageKey;
    icon: string;
    exact?: boolean;
    badge?: 'reviewCount' | 'runningJobs';
    prefix?: string;
    items?: NavItem[];
  };
  // Settings is a section with its own pages; they live under it in the sidebar
  // instead of a tab bar inside the page.
  const SETTINGS_ITEMS: NavItem[] = [
    { href: '/settings/providers', labelKey: 'nav.settings.providers' },
    { href: '/settings/routes', labelKey: 'nav.settings.routes' },
    { href: '/settings/presets', labelKey: 'nav.settings.presets' },
    { href: '/settings/studio', labelKey: 'nav.settings.studio' },
    { href: '/settings/trending', labelKey: 'nav.settings.trending' },
    { href: '/settings/runtime', labelKey: 'nav.settings.runtime' },
    { href: '/settings/storage', labelKey: 'nav.settings.storage' }
  ];
  const CREATE_ITEMS: NavItem[] = [
    { href: '/create/topic', labelKey: 'nav.create.topic' },
    { href: '/create/link', labelKey: 'nav.create.link' },
    { href: '/create/trending', labelKey: 'nav.create.trending' },
    { href: '/create/music', labelKey: 'nav.create.music' }
  ];
  const links: NavLink[] = [
    { href: '/', labelKey: 'nav.dashboard', icon: 'dashboard', exact: true },
    { href: '/create/topic', labelKey: 'nav.create', icon: 'add', prefix: '/create', items: CREATE_ITEMS },
    { href: '/videos', labelKey: 'nav.videos', icon: 'video' },
    { href: '/review', labelKey: 'nav.review', icon: 'checkmark--filled', badge: 'reviewCount' },
    { href: '/styles', labelKey: 'nav.styles', icon: 'catalog' },
    { href: '/niches', labelKey: 'nav.niches', icon: 'folder--open' },
    { href: '/jobs', labelKey: 'nav.jobs', icon: 'task', badge: 'runningJobs' },
    { href: '/settings/providers', labelKey: 'nav.settings', icon: 'settings', prefix: '/settings', items: SETTINGS_ITEMS }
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
    <button class="menu-btn" style="left:auto;right:12px;top:12px" aria-label={t('nav.closeMenu')} onclick={() => (navOpen = false)}>
      <Icon name="close" />
    </button>
  {:else}
    <button class="menu-btn" aria-label={t('nav.openMenu')} aria-expanded={false} onclick={() => (navOpen = true)}>
      <Icon name="dashboard" />
    </button>
  {/if}

  <div class="app" class:nav-open={navOpen}>
    <aside class="sidebar" aria-label={t('nav.main')}>
      <div class="brand">
        <span class="brand-mark" aria-hidden="true">AW</span>
        <span>
          <span class="brand-name">Afuy Webkit</span>
          <span class="brand-sub">{t('nav.brand.tagline')}</span>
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
            <span>{t(link.labelKey)}</span>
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
                >{t(item.labelKey)}</a>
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
            <button class="logout" title={t('nav.logout')} aria-label={t('nav.logout')}>
              <Icon name="logout" size={16} />
            </button>
          </form>
        </div>
        <form method="POST" action="/locale" class="inline-form" style="margin-top:10px">
          <input type="hidden" name="next" value={page.url.pathname + page.url.search} />
          <label class="small faint" for="locale-switch" style="display:block;margin-bottom:4px">{t('nav.language')}</label>
          <select id="locale-switch" name="locale" value={data.locale} onchange={(event) => event.currentTarget.form?.requestSubmit()} style="width:100%">
            {#each LOCALES as code}
              <option value={code}>{t(`locale.${code}` as MessageKey)}</option>
            {/each}
          </select>
        </form>
        <p class="small faint" style="margin:10px 0 0">{t('nav.footer')}</p>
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
