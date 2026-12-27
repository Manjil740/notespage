// Apply the reading palette before the first stylesheet is painted.
(() => {
  const key = 'study-atlas-theme';
  const system = matchMedia('(prefers-color-scheme: dark)');
  const offline = location.protocol === 'file:';
  const valid = value => ['system', 'light', 'dark'].includes(value);
  let preference = 'system';
  try {
    const saved = localStorage.getItem(key);
    if (valid(saved)) preference = saved;
  } catch { /* File readers may disable storage. */ }
  if (offline) {
    const incoming = new URL(location.href).searchParams.get('theme');
    if (valid(incoming)) preference = incoming;
  }

  function apply() {
    const dark = preference === 'dark' || (preference === 'system' && system.matches);
    document.documentElement.dataset.theme = dark ? 'dark' : 'light';
    document.querySelector('meta[name="theme-color"]').content = dark ? '#151d19' : '#244a36';
  }

  // Some browsers isolate localStorage separately for each offline HTML file.
  function updateOfflineLinks() {
    if (!offline) return;
    for (const link of document.querySelectorAll('a[href]')) {
      if (link.getAttribute('href').startsWith('#')) continue;
      const url = new URL(link.href);
      if (url.protocol !== 'file:' || !url.pathname.endsWith('.html')) continue;
      url.searchParams.set('theme', preference);
      link.href = url.href;
    }
  }

  apply();
  system.addEventListener('change', apply);
  document.addEventListener('DOMContentLoaded', () => {
    const control = document.getElementById('theme-choice');
    control.value = preference;
    updateOfflineLinks();
    control.addEventListener('change', () => {
      preference = control.value;
      try { localStorage.setItem(key, preference); } catch { /* Keep the session choice. */ }
      if (offline) {
        const url = new URL(location.href);
        url.searchParams.set('theme', preference);
        try { history.replaceState(null, '', url); } catch { /* Local history can be restricted. */ }
      }
      apply();
      updateOfflineLinks();
    });
    window.addEventListener('storage', event => {
      if (event.key !== key || !valid(event.newValue)) return;
      preference = event.newValue;
      control.value = preference;
      apply();
      updateOfflineLinks();
    });
  });
})();
