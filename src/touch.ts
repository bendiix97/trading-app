// Fingerbedienung des Charts. Der Chart-Baukasten bleibt nach dem Wischen sofort stehen, zoomt schwächer, als die Finger
// auseinandergehen, und dehnt die Achsen je nach Stelle verschieden stark. Deshalb kommen Finger hier an und nicht bei ihm.
// Maus und Trackpad laufen weiter über den Baukasten.
import type { AxisRange, Chart, Crosshair, PaneOptions, YAxis } from 'klinecharts';

export type Spot = { x: number; y: number };
export type Sample = { x: number; t: number };

// Werte wie in der offenen Chart-Bibliothek von TradingView (lightweight-charts): Haltezeit, Weg bis zum Ziehen, Ausrollen
const HOLD = 240, SLIDE = 5, DECAY = 0.997, SLOW = 0.2, FAST = 7, STILL = 50;
const BAR = { min: 1, max: 50 }; // Kerzenabstand, den Finger einstellen können

/** Tempo beim Loslassen in Bildpunkten je Millisekunde, aus den letzten 100 ms. 0, wenn der Finger vorher stand oder kaum lief. */
export function speed(track: Sample[], now: number): number {
  const last = track.at(-1);
  if (!last || now - last.t > STILL) return 0;
  const first = track.find((s) => last.t - s.t <= 100)!, time = last.t - first.t, v = time > 0 ? (last.x - first.x) / time : 0;
  return Math.abs(v) < SLOW ? 0 : Math.max(-FAST, Math.min(FAST, v));
}
/** Wie weit der Chart t Millisekunden nach dem Loslassen gerollt ist. */
export const rolled = (v: number, t: number): number => (v * (1 - DECAY ** t)) / -Math.log(DECAY);
/** Zoom zweier Finger: Die Kerzen gehen genau so weit auseinander wie die Finger, bis zur Grenze des Baukastens. */
export const pinchFactor = (bar: number, before: number, after: number): number => Math.max(Math.min(BAR.min, bar), Math.min(BAR.max, (bar * Math.max(after, 10)) / Math.max(before, 10))) / bar;
/** Preisbereich um seine Mitte dehnen. Ein Zug über knapp die halbe Höhe verdoppelt ihn, egal wo man anfasst. */
export function stretch(from: number, to: number, way: number, height: number): [number, number] {
  const middle = (from + to) / 2, half = ((to - from) / 2) * 2 ** Math.max(-3, Math.min(3, way / (height * 0.45)));
  return [middle - half, middle + half];
}

// Innere Teile des Baukastens, die es von außen nicht gibt (Version fest in package.json)
type Axis = YAxis & { setRange(r: AxisRange): void; getAutoCalcTickFlag(): boolean; setAutoCalcTickFlag(on: boolean): void };
interface Widget { getName(): string; dispatchEvent(name: string, event: object): boolean }
interface Inner { _chartEvent: { _findWidgetByEvent(at: Spot): { widget: Widget | null }; _makeWidgetEvent(event: object, widget: Widget): object }; updatePane(level: number): void }
interface Zone extends Spot { part: 'main' | 'price' | 'time'; pane: string; width: number; height: number } // x, y: linke obere Ecke

export interface Touch {
  /** Ausrollen anhalten und Fadenkreuz weg, zum Beispiel beim Wechsel des Coins. */
  reset(): void;
  /** Preisachse wieder von selbst einpassen. */
  auto(): void;
  /** Ob die Preisachse gerade von Hand gedehnt ist. */
  manual(): boolean;
  /** Kreuz zum Setzen von Punkten ein, mit null wieder aus. */
  aim(next: Aim | null): void;
  /** Preisachse der Kerzen dehnen, bis der gewünschte Bereich passt. Danach gilt sie als von Hand gedehnt. */
  fit(range: (from: number, to: number) => [number, number]): void;
  /** Dasselbe Kreuz neu einrasten, zum Beispiel nach dem Umschalten des Magneten. */
  again(): void;
}

/** Punkte setzen: Das Kreuz lässt sich von überall aus schieben, ein Tipp setzt den Punkt dort, wo es steht. */
export interface Aim {
  start: Spot;
  /** Das Kreuz wurde bewegt oder der Chart darunter. Gibt zurück, wo es zu sehen ist, eingerastet oder nicht. */
  move(raw: Spot): Spot;
  set(): void;
}
interface Drawings {
  /** Fläche, die beim Zeichnen über den Kerzen liegt */
  mask: HTMLElement;
  /** Ziehpunkt der ausgewählten Zeichnung in der Nähe */
  grab(at: Spot): Spot | null;
  /** An einer Kerze einrasten */
  snap(at: Spot): Spot;
}

export function openTouch(chart: Chart, canvas: HTMLElement, { mask, grab, snap }: Drawings): Touch {
  const inner = chart as unknown as Inner;
  let mode: 'none' | 'down' | 'pan' | 'cross' | 'price' | 'time' | 'pinch' | 'drawing' = 'none';
  let zone: Zone | null = null, start: Spot = { x: 0, y: 0 }, last = start, moved = false;
  let track: Sample[] = [], pinched = -Infinity, caught = false;
  let hold = 0, frame = 0, later = 0, cross: Spot | null = null, tapped = -Infinity;
  let two = { x: 0, y: 0, gap: 1 };
  let aiming: Aim | null = null, raw: Spot = { x: 0, y: 0 }; // raw: Kreuz ohne Einrasten
  let handle: Spot | null = null; // Ziehpunkt, der gerade am Finger hängt

  const spot = (t: { clientX: number; clientY: number }): Spot => { const b = canvas.getBoundingClientRect(); return { x: t.clientX - b.left, y: t.clientY - b.top }; };
  const panes = () => (chart.getPaneOptions() as PaneOptions[]).map((p) => p.id);
  const axes = (pane: string) => chart.getYAxes({ paneId: pane }) as Axis[];
  const refresh = () => chart.scrollByDistance(0);
  const manual = () => panes().some((p) => axes(p).some((a) => !a.getAutoCalcTickFlag()));

  function zoneAt({ x, y }: Spot): Zone | null {
    for (const pane of panes()) {
      const b = chart.getSize(pane, 'main');
      if (!b || y < b.top || y > b.top + b.height) continue;
      const part = pane === 'x_axis_pane' ? 'time' : x > b.left + b.width ? 'price' : 'main';
      return { part, pane, x: b.left, y: b.top, width: b.width, height: b.height };
    }
    return null;
  }
  /** Gibt einen Tipp oder Zug an die Zeichnungen weiter. true: Eine Zeichnung hat ihn angenommen. */
  function send(name: 'mouseDownEvent' | 'pressedMouseMoveEvent' | 'mouseUpEvent' | 'mouseClickEvent', at: Spot): boolean {
    const { widget } = inner._chartEvent._findWidgetByEvent(at);
    if (widget?.getName() !== 'main') return false;
    const taken = widget.dispatchEvent(name, inner._chartEvent._makeWidgetEvent({ ...at, pageX: at.x, pageY: at.y, isTouch: true, preventDefault: () => {} }, widget));
    if (taken) inner.updatePane(1);
    return taken;
  }
  /** Innerhalb des Felds bleiben, in dem der Finger angefangen hat. */
  const inside = (at: Spot, z: Zone): Spot => ({ x: Math.max(z.x, Math.min(at.x, z.x + z.width - 1)), y: Math.max(z.y, Math.min(at.y, z.y + z.height - 1)) });

  function showCross(at: Spot | null): void {
    const z = at && zoneAt(at);
    cross = z?.part === 'main' ? at : null;
    chart.executeAction('onCrosshairChange', (cross && z ? { x: cross.x - z.x, y: cross.y - z.y, paneId: z.pane } : null) as unknown as Crosshair);
  }
  const candles = (): Zone => ({ x: 0, y: 0, part: 'main', pane: 'candle_pane', ...size('candle_pane') });
  const size = (pane: string) => { const { width, height } = chart.getSize(pane, 'main')!; return { width, height }; };
  function paintAim(): void { if (aiming) showCross(aiming.move(raw)); }
  /** Nach dem Zoomen passt der Baukasten die Höhe erst im nächsten Bild an. Ohne zweites Mal säße das Kreuz daneben. */
  function followAim(): void { paintAim(); if (aiming) { cancelAnimationFrame(later); later = requestAnimationFrame(paintAim); } }
  function aim(next: Aim | null): void {
    if (!next && !aiming) return;
    stop();
    aiming = next;
    if (next) { raw = inside(next.start, candles()); paintAim(); } else showCross(null);
  }
  /** Preis mitschieben, aber nur nach eigenem Dehnen. Sonst passt sich die Höhe immer selbst an. */
  function movePrice(dy: number): void {
    if (!zone || zone.part === 'time' || !dy) return;
    for (const a of axes(zone.pane)) if (!a.getAutoCalcTickFlag()) { const { from, to } = a.getRange(), d = (dy / zone.height) * (to - from); setRange(a, from + d, to + d); }
  }
  function setRange(a: Axis, from: number, to: number): void {
    const range = to - from;
    a.setRange({ from, to, range, realFrom: from, realTo: to, realRange: range, displayFrom: from, displayTo: to, displayRange: range });
  }
  function auto(): void {
    for (const p of panes()) for (const a of axes(p)) a.setAutoCalcTickFlag(true);
    refresh();
  }

  function fit(range: (from: number, to: number) => [number, number]): void {
    for (const a of axes('candle_pane')) { const { from, to } = a.getRange(); setRange(a, ...range(from, to)); }
    refresh();
  }

  // ---- Ausrollen ----
  function stop(): void { cancelAnimationFrame(frame); frame = 0; }
  function roll(v: number): void {
    const begin = performance.now(), all = rolled(v, Infinity);
    let done = 0;
    const step = (now: number) => {
      const at = rolled(v, Math.max(0, now - begin));
      chart.scrollByDistance(at - done);
      done = at;
      frame = Math.abs(all - at) > 0.5 ? requestAnimationFrame(step) : 0;
    };
    frame = requestAnimationFrame(step);
  }

  // ---- Finger ----
  const pair = (list: TouchList) => { const [a, b] = [spot(list[0]!), spot(list[1]!)]; return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, gap: Math.hypot(a.x - b.x, a.y - b.y) }; };
  function down(e: TouchEvent): void {
    if (e.currentTarget === mask && !aiming) return; // der Stift zeichnet direkt
    // Nichts davon zum Baukasten und keine nachgemachten Mausklicks. Ein offenes Eingabefeld schließt sich wie sonst auch.
    e.preventDefault();
    e.stopPropagation();
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
    clearTimeout(hold);
    const list = e.targetTouches, rolling = frame !== 0;
    stop();
    if (list.length === 2 && mode !== 'drawing') { mode = 'pinch'; two = pair(list); return; }
    if (list.length !== 1) return;
    caught = rolling;
    start = last = spot(list[0]!);
    zone = zoneAt(start);
    moved = false;
    track = [];
    if (!zone) { mode = 'none'; return; }
    if (zone.part !== 'time' && !aiming) {
      handle = grab(start); // auch knapp neben dem Rand, dort sitzen Stop und Ziel
      if ((handle || zone.part === 'main') && send('mouseDownEvent', handle ?? start)) { mode = 'drawing'; if (handle) zone = candles(); showCross(null); return; }
    }
    mode = 'down';
    if (zone.part === 'main' && !aiming) hold = window.setTimeout(() => { mode = 'cross'; if (!cross) showCross(start); }, HOLD);
  }
  function move(e: TouchEvent): void {
    if (mode === 'none') return;
    e.preventDefault();
    e.stopPropagation();
    const list = e.targetTouches;
    if (mode === 'pinch') {
      if (list.length < 2) return;
      const now = pair(list);
      chart.zoomAtCoordinate(pinchFactor(chart.getBarSpace().bar, two.gap, now.gap), { x: two.x, y: two.y });
      movePrice(now.y - two.y);
      chart.scrollByDistance(now.x - two.x);
      two = now;
      followAim();
      return;
    }
    if (!zone || !list.length) return;
    const at = spot(list[0]!);
    if (mode === 'drawing') {
      if (!moved && Math.hypot(at.x - start.x, at.y - start.y) < SLIDE) return;
      moved = true;
      // Am Ziehpunkt bleibt der Abstand zum Finger, so verdeckt er ihn nicht. Das Kreuz zeigt Preis und Zeit dazu.
      last = handle ? snap(inside({ x: handle.x + at.x - start.x, y: handle.y + at.y - start.y }, zone)) : inside(at, zone);
      send('pressedMouseMoveEvent', last);
      if (handle) showCross(last);
      return;
    }
    if (mode === 'down') {
      const way = Math.hypot(at.x - start.x, at.y - start.y);
      if (way < SLIDE) return;
      clearTimeout(hold);
      mode = zone.part === 'price' ? 'price' : zone.part === 'time' ? 'time' : aiming || cross ? 'cross' : 'pan';
      last = { x: start.x + ((at.x - start.x) * SLIDE) / way, y: start.y + ((at.y - start.y) * SLIDE) / way }; // ohne Ruck los
    }
    const dx = at.x - last.x, dy = at.y - last.y;
    last = at;
    if (mode === 'pan') {
      track = [...track.filter((s) => e.timeStamp - s.t <= 100), { x: at.x, t: e.timeStamp }];
      movePrice(dy);
      chart.scrollByDistance(dx);
    } else if (mode === 'cross' && aiming) {
      raw = inside({ x: raw.x + dx, y: raw.y + dy }, candles());
      paintAim();
    } else if (mode === 'cross' && cross) {
      const all = { x: 0, y: 0, width: zone.width, height: chart.getSize('x_axis_pane', 'main')!.top } as Zone;
      showCross(inside({ x: cross.x + dx, y: cross.y + dy }, all));
    } else if (mode === 'time') {
      const bar = chart.getBarSpace().bar;
      chart.zoomAtCoordinate(pinchFactor(bar, 100, 100 * 2 ** (-dx / 120)), { x: zone.width, y: 0 });
    } else if (mode === 'price') {
      for (const a of axes(zone.pane)) { const { from, to } = a.getRange(); setRange(a, ...stretch(from, to, dy, zone.height)); }
      refresh();
    }
    if (mode === 'time' || mode === 'price') followAim();
  }
  function up(e: TouchEvent): void {
    if (mode === 'none' && e.currentTarget === mask && !aiming) return;
    e.preventDefault();
    e.stopPropagation();
    clearTimeout(hold);
    const list = e.targetTouches, lost = e.type === 'touchcancel';
    if (mode === 'pinch' && !lost) {
      if (list.length >= 2) { two = pair(list); return; }
      // Ein Finger bleibt liegen: Er schiebt weiter, ohne Sprung
      if (list.length === 1) { mode = aiming ? 'cross' : 'pan'; last = spot(list[0]!); zone = zoneAt(last); track = []; pinched = e.timeStamp; return; }
    }
    if (list.length && !lost && mode !== 'drawing') return; // eine Zeichnung ist fertig, sobald ein Finger weggeht
    const was = mode;
    mode = 'none';
    if (was === 'drawing') { if (!moved) last = handle ?? start; send('mouseUpEvent', last); if (!moved && !lost) send('mouseClickEvent', last); if (cross) showCross(null); return; }
    if (lost) return;
    if (was === 'pan' && e.timeStamp - pinched > 150) { const v = speed(track, e.timeStamp); if (v) roll(v); return; }
    if (was !== 'down' || caught || !zone) return;
    if (zone.part === 'price') { const twice = e.timeStamp - tapped < 400; tapped = twice ? -Infinity : e.timeStamp; if (twice) auto(); }
    else if (aiming) { if (zone.part === 'main') { paintAim(); aiming.set(); } } else if (cross) showCross(null);
    else if (zone.part === 'main') send('mouseClickEvent', start);
  }
  const all = { capture: true, passive: false };
  for (const el of [canvas, mask]) {
    el.addEventListener('touchstart', down, all);
    el.addEventListener('touchmove', move, all);
    el.addEventListener('touchend', up, all);
    el.addEventListener('touchcancel', up, all);
  }
  // Auch ein Tipp neben den Chart hält ihn an
  document.addEventListener('touchstart', (e) => { if (!canvas.contains(e.target as Node)) stop(); }, { capture: true, passive: true });
  return { reset: () => { stop(); showCross(null); }, auto, manual, aim, fit, again: paintAim };
}
