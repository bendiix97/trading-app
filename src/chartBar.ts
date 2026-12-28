// Schwebende Werkzeugleiste über dem Chart: am Griff verschieben, antippen macht sie klein, der Platz bleibt gemerkt.
export interface Place { x: number; y: number; small: boolean } // x, y: Anteil am freien Platz, 0 ist links und oben
export interface Size { width: number; height: number }
const EDGE = 8, AXIS = 26, SLIDE = 6; // AXIS: unten bleibt die Zeitachse frei
export const START: Place = { x: 0.5, y: 1, small: false };

const room = (box: Size, bar: Size) => ({ x: Math.max(0, box.width - bar.width - 2 * EDGE), y: Math.max(0, box.height - bar.height - EDGE - AXIS) });
const part = (v: number, all: number, old: number) => (all > 0 ? Math.max(0, Math.min(1, v / all)) : old);
/** Linke obere Ecke der Leiste in ihrem Kasten. */
export function spotOf(p: Place, box: Size, bar: Size): { left: number; top: number } {
  const r = room(box, bar);
  return { left: EDGE + p.x * r.x, top: EDGE + p.y * r.y };
}
/** Umgekehrt: der gemerkte Platz zu einer Ecke. Geht es in eine Richtung nicht weiter, bleibt der alte Wert. */
export function placeOf(left: number, top: number, old: Place, box: Size, bar: Size): Place {
  const r = room(box, bar);
  return { ...old, x: part(left - EDGE, r.x, old.x), y: part(top - EDGE, r.y, old.y) };
}
export function readPlace(raw: unknown): Place {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>, share = (v: unknown, d: number) => (typeof v === 'number' && v >= 0 && v <= 1 ? v : d);
  return { x: share(r.x, START.x), y: share(r.y, START.y), small: r.small === true };
}

/** moved: Die Leiste steht woanders oder ist anders groß. done ist falsch, solange der Finger noch zieht. */
export function openBar(bar: HTMLElement, grip: HTMLElement, get: () => Place, set: (p: Place) => void, moved: (top: number, done: boolean) => void): { paint: () => void } {
  const box = bar.parentElement!, size = (el: HTMLElement): Size => ({ width: el.offsetWidth, height: el.offsetHeight });
  let from: { x: number; y: number; left: number; top: number } | null = null, dragged = false, ended = -Infinity;
  function paint(): void {
    if (!box.offsetWidth || !box.offsetHeight) return; // gerade nicht zu sehen
    const { left, top } = spotOf(get(), size(box), size(bar));
    Object.assign(bar.style, { left: `${Math.round(left)}px`, top: `${Math.round(top)}px` });
    moved(Math.round(top), !bar.classList.contains('moving'));
  }
  const shift = (left: number, top: number) => { set(placeOf(left, top, get(), size(box), size(bar))); paint(); };
  grip.onpointerdown = (e) => {
    if (e.button) return;
    from = { x: e.clientX, y: e.clientY, left: bar.offsetLeft, top: bar.offsetTop };
    dragged = false;
    grip.setPointerCapture(e.pointerId);
  };
  grip.onpointermove = (e) => {
    if (!from) return;
    const dx = e.clientX - from.x, dy = e.clientY - from.y;
    if (!dragged && Math.hypot(dx, dy) < SLIDE) return;
    dragged = true;
    bar.classList.add('moving');
    shift(from.left + dx, from.top + dy);
  };
  const toggle = () => set({ ...get(), small: !get().small });
  const end = (tap: boolean) => {
    if (!from) return;
    from = null;
    bar.classList.remove('moving');
    paint();
    ended = performance.now();
    if (tap) toggle();
  };
  grip.onpointerup = () => end(!dragged);
  grip.onpointercancel = () => end(false);
  // Nach dem Ziehen liefert der Browser den nächsten Tipp nicht immer als Klick. Der Klick gilt nur für Tastatur und Vorlesen.
  grip.addEventListener('touchend', (e) => e.preventDefault());
  grip.onclick = () => { if (performance.now() - ended > 500) toggle(); };
  grip.onkeydown = (e) => {
    const way = ({ ArrowLeft: [-24, 0], ArrowRight: [24, 0], ArrowUp: [0, -24], ArrowDown: [0, 24] } as Record<string, [number, number]>)[e.key];
    if (!way) return;
    e.preventDefault();
    shift(bar.offsetLeft + way[0], bar.offsetTop + way[1]);
  };
  const watch = new ResizeObserver(paint);
  watch.observe(box);
  watch.observe(bar);
  return { paint };
}
