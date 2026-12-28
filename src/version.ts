// Findet eine neue Version der App. Kurz nach dem Start lädt sie sich selbst neu, später erscheint nur der Knopf, damit keine Eingabe verloren geht.
const FAST = 15_000, TRIED = 'neu-geladen';
declare const __STAND__: number; // Zeitpunkt des Commits, aus vite.config.ts
export const STAND = __STAND__;

const mine = [...document.querySelectorAll('script[src*="assets/"],link[href*="assets/"]')].map((e) => (e.getAttribute('src') ?? e.getAttribute('href')!).split('/').at(-1)!);
let touched = false, last = 0;
for (const type of ['pointerdown', 'keydown'] as const) addEventListener(type, () => { touched = true; }, { once: true, capture: true });
if (/^\?v=\d+$/.test(location.search)) history.replaceState(null, '', location.pathname + location.hash);

/** Die Zahl umgeht den Speicher von Browser und Verteilnetz. */
export const reloadApp = () => location.replace(`./?v=${Date.now()}${location.hash}`);

export type Check = 'neu' | 'gleich' | 'fehler';
/** neu: found wird gerufen oder die App lädt gerade neu. nebenbei: höchstens einmal je Minute. chart: Seine Datei fehlt. knopf: Der Nutzer hat gesucht. */
export async function checkVersion(found: () => void, why: 'nebenbei' | 'chart' | 'knopf' = 'nebenbei'): Promise<Check | null> {
  if (!import.meta.env.PROD || (why === 'nebenbei' && (!navigator.onLine || Date.now() - last < 60_000))) return null;
  last = Date.now();
  try {
    const res = await fetch(`./?v=${last}`, { cache: 'no-store' }), html = await res.text();
    if (!res.ok || !html.includes('id="v-markt"')) return 'fehler';
    if (mine.every((f) => html.includes(f))) return 'gleich';
    const names = (html.match(/assets\/[\w-]+\.\w+/g) ?? []).join(); // nur ein Versuch je Version, sonst lüde die App im Kreis
    const free = why === 'chart' || (!touched && performance.now() < FAST);
    if (why === 'knopf' || (free && sessionStorage.getItem(TRIED) !== names)) {
      sessionStorage.setItem(TRIED, names);
      reloadApp();
    } else found();
    return 'neu';
  } catch { return 'fehler'; }
}
