// Läuft vor dem ersten Bild, damit die App nicht kurz in der falschen Farbe aufblitzt.
(() => {
  const media = matchMedia('(prefers-color-scheme: light)');
  const read = () => { try { return localStorage.getItem('darstellung') || 'auto'; } catch { return 'auto'; } };
  let choice = read();
  const apply = () => {
    const light = choice === 'light' || (choice === 'auto' && media.matches);
    document.documentElement.dataset.theme = light ? 'light' : 'dark';
    document.querySelector('meta[name=theme-color]').content = light ? '#e4edf1' : '#06141b';
  };
  window.theme = {
    get choice() { return choice; },
    set(next) { choice = next; try { localStorage.setItem('darstellung', next); } catch { /* gilt dann nur bis zum Schließen */ } apply(); },
  };
  media.addEventListener('change', apply);
  apply();
})();
