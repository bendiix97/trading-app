// Läuft vor dem ersten Bild, damit die App nicht kurz in der falschen Farbe aufblitzt.
(() => {
  const media = matchMedia('(prefers-color-scheme: light)');
  const read = () => { try { return localStorage.getItem('darstellung') || 'auto'; } catch { return 'auto'; } };
  let choice = read();
  const apply = () => {
    const light = choice === 'light' || (choice === 'auto' && media.matches);
    document.documentElement.dataset.theme = light ? 'light' : 'dark';
    // Neu einsetzen statt nur ändern: So übernimmt Safari die Farbe der Statusleiste zuverlässiger.
    const old = document.querySelector('meta[name=theme-color]');
    const meta = old.cloneNode();
    meta.content = light ? '#e4edf1' : '#06141b';
    old.replaceWith(meta);
  };
  window.theme = {
    get choice() { return choice; },
    set(next) { choice = next; try { localStorage.setItem('darstellung', next); } catch { /* gilt dann nur bis zum Schließen */ } apply(); },
  };
  media.addEventListener('change', apply);
  apply();
})();
