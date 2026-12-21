// Apply the host palette before embedded editors finish loading.
(() => {
  if (parent === window) return;
  let host;
  try { host = parent.document.documentElement; } catch { return; }
  const sync = () => {
    const palette = getComputedStyle(host);
    const style = document.documentElement.style;
    for (const key of ['--bg', '--accent', '--border', '--ink']) {
      style.setProperty(key, palette.getPropertyValue(key));
    }
    style.setProperty('--panel', 'var(--bg)');
  };
  sync();
  const observer = new MutationObserver(sync);
  observer.observe(host, { attributeFilter: ['data-theme', 'data-accent', 'data-a11y-contrast'] });
  window.addEventListener('pagehide', () => observer.disconnect(), { once: true });
})();
