// Der Chart-Tab. Wird erst beim Öffnen geladen, samt Chart-Baukasten.
import { init, registerLocale, type Chart, type Overlay, type OverlayCreate, type Period } from 'klinecharts';
import { effectiveFees, parseNumber, targetForRule, type Side, type TradeInput } from './calc';
import { savedSettings, type Idea } from './calculator';
import { openFeed, type FeedState } from './chartFeed';
import { footprintHelp, openFootprint } from './footprintView';
import { openFutures, type FuturesFeed } from './futuresFeed';
import { formName, gaps, linesNow, merge, PRODUCT, reason, stoppedSince, yesterday } from './linien';
import { context, plus, ratio, register, roundTick, type Extra, type Level, type TrendDrawing, type TrendMark } from './chartOverlays';
import { AVERAGES, bigNumber, COLORS, FRAMES, german, INDICATORS, isDrawing, isPosition, MAX_BELOW, position, readSettings, sidesOk, TOOLS, untilClose, viewFits, VIEWS, type Candle, type Drawing, type Frame, type IndicatorId, type Tool, type View } from './chartTools';
import { COINS, type Coin } from './coins';
import { journal } from './journalStore';
import { create as createTest, type Retest } from './retest';
import { age, clock, DASH, dec, esc, moneyIn } from './format';
import { stoppedHtml } from './market';
import { currency, get, needTrend, onChange, readLocal, refresh, writeLocal } from './store';
import { dayOf, trendCard, trendShort } from './trendCard';
import { trendStanding } from './trendJournal';
import { dayCandles, played, trendView, type TrendView } from './trendChart';

const SETTINGS = 'chart-v1', DRAWINGS = 'zeichnungen-v1';
const PALETTE = ['#2f8fff', '#f2a900', '#12b886', '#f0525f', '#a26bff'];
const LINES: Record<number, string> = { 9: '#f0525f', 20: '#2f8fff', 50: '#f2a900', 100: '#12b886', 200: '#a26bff' };
const PERIODS: Record<Frame, Period> = { '1m': { type: 'minute', span: 1 }, '5m': { type: 'minute', span: 5 }, '15m': { type: 'minute', span: 15 }, '1h': { type: 'hour', span: 1 }, '4h': { type: 'hour', span: 4 }, '1T': { type: 'day', span: 1 }, '1W': { type: 'week', span: 1 } };
const svg = (d: string) => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg>`;
const ICONS: Record<Tool, string> = {
  long: 'M4 14h16M4 19h16V5H4zM12 11V7M10 9l2-2 2 2', short: 'M4 10h16M4 19h16V5H4zM12 13v4M10 15l2 2 2-2',
  segment: 'M5 19 19 5M4 20h.01M20 4h.01', rayLine: 'M5 19 21 3M4 20h.01', straightLine: 'M3 21 21 3M9 15h.01M15 9h.01',
  horizontalStraightLine: 'M2 12h20', horizontalRayLine: 'M5 12h17M4 12h.01', verticalStraightLine: 'M12 2v20', parallelStraightLine: 'M3 15 17 3M7 21 21 9',
  fib: 'M3 4h18M3 9h18M3 14h18M3 20h18', box: 'M4 6h16v12H4z', measure: 'M3 16 16 3l5 5L8 21zM9 10l2 2M12 7l2 2M6 13l2 2',
  brush: 'M4 20c3 0 3-4 6-6L19 5l-3-1-7 8c-3 2-4 4-5 8z', note: 'M5 6V4h14v2M12 4v16M9 20h6',
};
const EYE = 'M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12zM12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6';
type Spot = { x: number; y: number }; // Bildpunkte im Kerzenfeld
const SIGNS = { list: 'M3 17l5-6 4 3 8-9M3 21h18', full: 'M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5', undo: 'M8 5 4 9l4 4M4 9h10a5 5 0 0 1 0 10h-3', now: 'M5 5l7 7-7 7M19 5v14', bin: 'M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13', close: 'M6 6l12 12M18 6 6 18' };
const round = (id: string, name: string, d: string, more = '') => `<button type="button" class="round" id="${id}" aria-label="${name}" ${more}>${svg(d)}</button>`;

let shown: ((open: boolean) => void) | null = null;
export const setOpen = (open: boolean) => shown?.(open);

export function mountChart(root: HTMLElement, onCheck: (idea: Idea) => void, onTests: () => void, onLage: (coin: Coin) => void): void {
  const settings = readSettings(readLocal<unknown>(SETTINGS, null));
  const store: Record<string, Drawing[]> = {};
  for (const [key, all] of Object.entries(readLocal<Record<string, unknown>>(DRAWINGS, {}))) if (Array.isArray(all)) store[key] = all.filter(isDrawing);
  const undo: Record<string, string[]> = {};

  root.innerHTML = `<div class="chart-row"><div class="switch" role="group" aria-label="Coin">${Object.entries(COINS).map(([id, c]) => `<button type="button" data-chart-coin="${id}" aria-label="${c.name}">${c.symbol}</button>`).join('')}</div>
      ${round('chart-indicators', 'Indikatoren wählen', SIGNS.list)}${round('chart-eye', 'Indikatoren zeigen', EYE)}${round('chart-full', 'Großansicht', SIGNS.full)}</div>
    <div class="chart-row"><div class="switch" role="group" aria-label="Zeiteinheit">${Object.keys(FRAMES).map((f) => `<button type="button" data-frame="${f}">${f}</button>`).join('')}</div></div>
    <div class="chart-row" id="lines-row"><button type="button" id="lines-switch" aria-haspopup="menu" aria-expanded="false" aria-controls="view-menu"><span></span>${svg('M6 9l6 6 6-6')}</button><div id="view-menu" role="menu" aria-label="Anzeige im Chart" hidden></div><span id="lines-short" role="status"></span><button type="button" id="foot-jump">Footprint ↓</button></div>
    <p class="chart-info"><b id="chart-price"></b><span id="chart-pair"></span><span id="chart-state"></span></p>
    <div class="chart-box"><div id="chart-canvas"></div><div id="chart-mask" hidden></div><div id="chart-hint" hidden><span></span><button type="button">Abbrechen</button></div>${round('chart-now', 'Zum neuesten Kurs', SIGNS.now, 'hidden')}</div>
    <div class="chart-row"><div class="favs" role="group" aria-label="Favoriten"></div>${round('chart-undo', 'Rückgängig', SIGNS.undo)}<button type="button" id="chart-tools" class="round" aria-label="Alle Werkzeuge">${svg('M4 20l4-1L19 8l-3-3L5 16zM14 7l3 3')}</button></div>
    <section class="card" id="foot-card" hidden><h2>Footprint<small><span class="down">links verkauft</span><br><span class="up">rechts gekauft</span></small><button type="button" class="round" id="foot-help" aria-label="So liest du den Footprint">?</button></h2><div id="foot-body"></div></section>
    <section class="card" id="lines-card" hidden></section>
    <div id="selected" hidden></div><dialog id="sheet"></dialog>`;
  const $ = <T extends HTMLElement = HTMLElement>(q: string) => root.querySelector<T>(q)!;
  const canvas = $('#chart-canvas'), panel = $('#selected'), sheet = $<HTMLDialogElement>('#sheet'), hint = $('#chart-hint');

  register();
  registerLocale('de-DE', { time: 'Zeit: ', open: 'O: ', high: 'H: ', low: 'T: ', close: 'S: ', volume: 'Vol: ', change: 'Änderung: ', turnover: 'Umsatz: ', second: 's', minute: 'm', hour: 'h', day: 'T', week: 'W', month: 'M', year: 'J' });
  const chart: Chart = init(canvas, {
    locale: 'de-DE', timezone: 'Europe/Berlin', thousandsSeparator: { sign: '.', format: german }, decimalFold: { format: String }, hotkey: { enabled: false },
    formatter: {
      formatBigNumber: bigNumber,
      formatExtendText: ({ type, data }) => (type === 'last_price' ? untilClose((data as Candle | undefined)?.timestamp, FRAMES[settings.frame], Date.now()) : ''),
      formatDate: ({ dateTimeFormat, timestamp, template }) => {
        const p = Object.fromEntries(dateTimeFormat.formatToParts(timestamp).map((x) => [x.type, x.value])) as Record<string, string>;
        return { 'YYYY': p.year!, 'YYYY-MM': `${p.month}.${p.year}`, 'MM-DD': `${p.day}.${p.month}.`, 'HH:mm': `${p.hour}:${p.minute}` }[template] ?? `${p.day}.${p.month}.${p.year}${template.includes('HH') ? ` ${p.hour}:${p.minute}` : ''}`;
      },
    },
  })!;

  let bars: Candle[] = [], push: ((c: Candle) => void) | null = null;
  chart.setDataLoader({ getBars: ({ type, callback }) => callback(type === 'init' ? [...bars] : [], false), subscribeBar: ({ callback }) => { push = callback; }, unsubscribeBar: () => { push = null; } });
  chart.setOffsetRightDistance(48);

  let stopFoot: (() => void) | null = null, footStep = 50;
  let open = false, stop: (() => void) | null = null, key = '', state: FeedState = { live: false, failed: false, time: null };
  let drawing: { tool: Tool; points: Spot[] } | null = null, selected: Overlay<Extra> | null = null;
  const keep = () => writeLocal(SETTINGS, settings);
  const press = (q: string, on: (b: HTMLElement) => boolean) => root.querySelectorAll<HTMLElement>(q).forEach((b) => b.setAttribute('aria-pressed', String(on(b))));
  /** „Linien von gestern“: Kerzen und Linien kommen dann beide von Kraken Futures, immer in Dollar. */
  const linesOn = () => settings.view === 'linien' && settings.coin === 'btc' && settings.frame === '15m';
  /** „Trendfolge“: Marken aus den Tageskerzen von Kraken Futures, auf allen Zeiteinheiten, immer in Dollar. */
  const trendOn = () => settings.view === 'trend';
  const viewOn = () => linesOn() || trendOn();
  /** Kerzen von Kraken Futures. Andere Zeiteinheiten gibt Kraken nicht für Browser frei, dort sind es Kerzen vom Spotmarkt. */
  const trendDay = () => trendOn() && settings.frame === '1T';
  const futuresOn = () => linesOn() || trendDay();
  /** Der Footprint kommt immer vom Spotmarkt, auch unter den Futures-Kerzen. Das steht dort dabei. */
  const footOn = () => settings.coin === 'btc' && settings.frame === '15m';
  const cur = () => (viewOn() ? 'usd' : currency.value);
  const spotKey = () => (futuresOn() ? `${settings.coin}-futures` : `${settings.coin}-${cur()}`);

  // ---- Farben ----
  function paintTheme(): void {
    const css = getComputedStyle(document.documentElement), c = (n: string) => css.getPropertyValue(`--${n}`).trim();
    const [text, dim, up, down, back] = ['text', 'dim', 'up', 'down', 'bg'].map(c) as [string, string, string, string, string];
    Object.assign(context, { up, down, text, back });
    const line = `${dim}2b`, font = { family: '-apple-system, system-ui, sans-serif', color: dim, size: 11 };
    const legend = { ...font, marginLeft: 6, marginTop: 3, marginRight: 4, marginBottom: 0 };
    const axis = { axisLine: { color: line }, tickLine: { show: false }, tickText: font };
    const cross = { line: { color: dim }, text: { ...font, color: back, backgroundColor: dim, borderColor: dim } };
    const colors = [LINES[20]!, LINES[50]!, LINES[9]!, LINES[100]!, LINES[200]!];
    chart.setStyles({
      grid: { horizontal: { color: line, style: 'solid' }, vertical: { show: false } },
      candle: {
        bar: { upColor: up, downColor: down, noChangeColor: dim, upBorderColor: up, downBorderColor: down, noChangeBorderColor: dim, upWickColor: up, downWickColor: down, noChangeWickColor: dim },
        priceMark: { high: { show: false }, low: { show: false }, last: { upColor: up, downColor: down, noChangeColor: dim, text: { ...font, size: 12, color: back }, extendTexts: [{ ...font, show: true, size: 12, color: back, backgroundColor: null, position: 'below_price', updateInterval: 1000, style: 'fill', weight: 'normal', borderStyle: 'solid', borderDashedValue: [2, 2], borderSize: 0, borderColor: 'transparent', borderRadius: 2, paddingLeft: 4, paddingTop: 1, paddingRight: 4, paddingBottom: 4 }] } },
        tooltip: { showRule: 'follow_cross', title: { show: false }, legend: { ...legend, defaultValue: DASH } },
      },
      indicator: {
        lines: colors.map((color) => ({ style: 'solid', smooth: false, size: 1.5, dashedValue: [2, 2], color })), bars: [{ style: 'fill', borderStyle: 'solid', borderSize: 1, borderDashedValue: [2, 2], upColor: `${up}99`, downColor: `${down}99`, noChangeColor: dim }],
        tooltip: { title: { ...legend, showParams: false }, legend: { ...legend, defaultValue: DASH } },
      },
      xAxis: axis, yAxis: axis, separator: { color: line, activeBackgroundColor: line }, crosshair: { horizontal: cross, vertical: cross },
      overlay: { point: { radius: 6, borderSize: 11, activeRadius: 7, activeBorderSize: 12, color: text }, text: { ...font, size: 12 } },
    });
  }

  // ---- Indikatoren ----
  function applyIndicators(): void {
    chart.removeIndicator();
    press('#chart-eye', () => !settings.hidden);
    if (trendDay()) trendIndicator();
    if (settings.hidden || viewOn()) return; // Mit Linien nur 190 Kerzen und mögliche Lücken: Durchschnitte wären falsch
    const lines = (list: number[]) => ({ lines: list.map((n) => ({ style: 'solid' as const, smooth: false, size: 1.5, dashedValue: [2, 2], color: LINES[n]! })) });
    for (const [name, chosen] of [['EMA', settings.ema], ['MA', settings.sma]] as const) {
      const list = AVERAGES.filter((n) => chosen.includes(n)), styles = lines(list);
      if (name === 'MA') styles.lines.forEach((l) => { (l as { style: string }).style = 'dashed'; });
      if (list.length) chart.createIndicator({ name, paneId: 'candle_pane', shortName: '', calcParams: list, styles }, true);
    }
    for (const id of settings.indicators) {
      const { params, below } = INDICATORS[id];
      if (!below) { chart.createIndicator({ name: id, paneId: 'candle_pane', shortName: '', calcParams: [...params] }, true); continue; }
      chart.createIndicator({ name: id, calcParams: [...params], paneId: `pane-${id}`, ...(id === 'VOL' ? {} : { precision: 2 }) }, true);
    }
    fitPanes();
  }
  /** Die Kerzen behalten immer mehr als die halbe Höhe. */
  function fitPanes(): void {
    const below = settings.hidden || viewOn() ? [] : settings.indicators.filter((i) => INDICATORS[i].below);
    for (const id of below) chart.setPaneOptions({ id: `pane-${id}`, minHeight: 30, height: Math.round(Math.min(90, (canvas.clientHeight * 0.45) / below.length)) });
  }

  // ---- Zeichnungen ----
  const styleOf = (color: number) => ({ line: { color: PALETTE[color]!, size: 2 }, point: { color: PALETTE[color]!, borderColor: `${PALETTE[color]}55`, activeColor: PALETTE[color]!, activeBorderColor: `${PALETTE[color]}77` } });
  const events: Partial<OverlayCreate<Extra>> = {
    onSelected: ({ overlay }) => select(overlay),
    onDeselected: ({ overlay }) => { chart.overrideOverlay({ id: overlay.id, lock: true }); if (selected?.id === overlay.id) select(null); },
    onPressedMoving: () => paintPanel(),
    onPressedMoveEnd: () => { saveDrawings(); paintPanel(); },
    onRightClick: (e) => (e as { preventDefault?: () => void }).preventDefault?.(),
  };
  const mine = () => chart.getOverlays({ groupId: 'mine' }).filter((o) => o.currentStep === -1) as Overlay<Extra>[];
  function saveDrawings(remember = true): void {
    const next: Drawing[] = mine().map((o) => ({ id: o.id, tool: o.name as Tool, color: o.extendData.color, text: o.extendData.text, points: o.points.map((p) => ({ t: p.timestamp!, v: p.value! })) })).filter(isDrawing);
    const before = JSON.stringify(store[key] ?? []);
    if (before === JSON.stringify(next)) return;
    if (remember) undo[key] = [...(undo[key] ?? []), before].slice(-30);
    store[key] = next;
    writeLocal(DRAWINGS, store);
    paintBar();
  }
  function showDrawings(): void {
    select(null);
    cancel();
    chart.removeOverlay({ groupId: 'mine' });
    // Gesperrt, bis man sie antippt: So verschiebt man beim Wischen den Chart und nicht aus Versehen eine Zeichnung.
    for (const d of store[key] ?? []) chart.createOverlay({ ...events, name: d.tool, id: d.id, groupId: 'mine', lock: true, points: d.points.map((p) => ({ timestamp: p.t, value: p.v })), extendData: { color: d.color, text: d.text }, styles: styleOf(d.color) } as OverlayCreate);
  }
  /* Beim Zeichnen liegt eine eigene Fläche über den Kerzen. So landet jeder Tipp bei der neuen Zeichnung
     und nicht bei einer vorhandenen. Man kann Punkte einzeln antippen oder die Linie in einem Zug ziehen. */
  const PANE = { paneId: 'candle_pane' };
  const create = (id: string, tool: Tool, points: object[], more = {}) => chart.createOverlay({ ...events, name: tool, id, groupId: 'mine', lock: true, points, extendData: { color: 0, text: '' }, styles: styleOf(0), ...more } as OverlayCreate);
  function toPoint({ x, y }: Spot, exact: boolean): { timestamp: number; value: number } {
    const p = chart.convertFromPixel([{ x, y }], PANE) as [{ timestamp: number; value: number }];
    const { timestamp, value } = p[0], at = chart.convertToPixel({ timestamp, value }, PANE) as Spot;
    return { timestamp: exact ? Math.round(timestamp + ((x - at.x) / chart.getBarSpace().bar) * FRAMES[settings.frame] * 60_000) : timestamp, value };
  }
  function preview(points: Spot[]): void {
    chart.removeOverlay({ id: 'draft' });
    if (drawing && points.length > 1) create('draft', drawing.tool, points.map((p) => toPoint(p, drawing!.tool === 'brush')), { groupId: 'draft' });
  }
  function cancel(): void {
    drawing = null;
    preview([]);
    paintBar();
  }
  function start(tool: Tool): void {
    sheet.close();
    select(null);
    cancel();
    if (!bars.length) return;
    drawing = { tool, points: [] };
    paintBar();
  }
  function finish(): void {
    const { tool, points } = drawing!, id = crypto.randomUUID();
    cancel();
    create(id, tool, isPosition(tool) ? place(points[0]!, tool) : points.map((p) => toPoint(p, tool === 'brush')));
    saveDrawings();
    select(mine().find((o) => o.id === id) ?? null);
  }
  const mask = $('#chart-mask');
  let down: Spot | null = null;
  const spot = (e: PointerEvent): Spot => { const b = mask.getBoundingClientRect(); return { x: Math.min(Math.max(e.clientX - b.left, 0), b.width), y: Math.min(Math.max(e.clientY - b.top, 0), b.height) }; };
  const far = (a: Spot, b: Spot) => Math.hypot(a.x - b.x, a.y - b.y) > 12;
  mask.onpointerdown = (e) => {
    if (!drawing || !e.isPrimary) return;
    e.preventDefault();
    mask.setPointerCapture(e.pointerId);
    down = spot(e);
    drawing.points.push(down);
    preview(drawing.points);
    paintBar();
  };
  mask.onpointermove = (e) => {
    if (!drawing || !e.isPrimary || (!down && e.pointerType === 'touch')) return;
    const p = spot(e), { points, tool } = drawing;
    if (tool === 'brush') { if (down && Math.hypot(p.x - points.at(-1)!.x, p.y - points.at(-1)!.y) > 3) { points.push(p); preview(points); } return; }
    if (points.length && points.length < TOOLS[tool].points && (!down || far(down, p))) preview([...points, p]);
  };
  mask.onpointerup = (e) => {
    if (!drawing || !down || !e.isPrimary) return;
    const p = spot(e), { points, tool } = drawing, moved = far(down, p), need = TOOLS[tool].points;
    down = null;
    if (tool === 'brush') { if (points.length > 1) finish(); else cancel(); return; }
    if (moved) { if (need === 1) points[0] = p; else if (points.length < need) points.push(p); }
    if (points.length >= need) finish(); else paintBar();
  };
  mask.onpointercancel = () => { down = null; cancel(); };
  /** Long/Short: ein Tipp auf den Einstieg, Stop und Ziel stehen erst einmal sichtbar im Verhältnis 1 : 2 daneben. */
  function place(at: Spot, side: Side): object[] {
    const main = chart.getSize('candle_pane', 'main')!, dir = side === 'long' ? 1 : -1;
    const left = Math.max(0, Math.min(at.x, main.width - 172)), a = toPoint({ x: left, y: at.y }, false), b = toPoint({ x: left + 165, y: at.y + dir * main.height / 9 }, false);
    const entry = roundTick(a.value), gap = Math.max(roundTick(Math.abs(b.value - entry)), 10 ** -context.tick);
    return [{ timestamp: a.timestamp, value: entry }, { timestamp: b.timestamp, value: roundTick(entry - dir * gap) }, { timestamp: b.timestamp, value: roundTick(entry + dir * 2 * gap) }];
  }

  // ---- Auswahl: Feld unten ----
  const prices = (o: Overlay<Extra>) => o.points.map((p) => roundTick(p.value!)) as [number, number, number];
  /** Zeigt die Ziehpunkte. Der Baukasten kann das von außen nicht, deshalb über seinen inneren Speicher (Version fest in package.json). */
  function mark(o: Overlay<Extra> | null): void {
    type Inner = { getChartStore(): { setClickOverlayInfo(info: object, on: () => void, off: () => void): void } };
    const none = () => {};
    (chart as unknown as Inner).getChartStore().setClickOverlayInfo({ paneId: 'candle_pane', overlay: o, figureType: o ? 'other' : 'none', figureIndex: -1, figure: null }, none, none);
  }
  function select(o: Overlay<Extra> | null): void {
    if (selected && selected !== o) chart.overrideOverlay({ id: selected.id, lock: true });
    selected = o;
    mark(o);
    panel.hidden = !o;
    if (!o) { panel.innerHTML = ''; return; }
    chart.overrideOverlay({ id: o.id, lock: false });
    const tool = o.name as Tool, input = (id: string, name: string) => `<label>${name}<div class="input"><input id="p-${id}" inputmode="decimal" autocomplete="off"></div></label>`;
    panel.innerHTML = `<h2>${TOOLS[tool].name}${round('p-bin', 'Löschen', SIGNS.bin)}${round('p-close', 'Schließen', SIGNS.close)}</h2>${isPosition(tool)
      ? `<div class="three-in">${input('entry', 'Einstieg')}${input('stop', 'Stop')}${input('target', 'Ziel')}</div><p id="p-text" role="status"></p><div class="actions"><button type="button" id="p-rule"></button>${linesOn() ? '<button type="button" id="p-test" class="button main">Als Test ins Journal</button>' : trendOn() ? '' : '<button type="button" id="p-check" class="button main">Im Rechner prüfen</button>'}</div>${linesOn() ? '<p id="p-saved" role="status"></p>' : ''}`
      : `${tool === 'note' ? '<div class="input"><input id="p-note" maxlength="60" placeholder="Text" aria-label="Text"></div>' : ''}${tool === 'measure' ? '' : `<div class="colors" role="group" aria-label="Farbe">${PALETTE.slice(0, COLORS).map((_, i) => `<button type="button" data-color="${i}" aria-label="Farbe ${i + 1}"></button>`).join('')}</div>`}`}`;
    const p = <T extends HTMLElement = HTMLElement>(id: string) => panel.querySelector<T>(`#p-${id}`)!;
    p('close').onclick = () => select(null);
    p('bin').onclick = () => { select(null); chart.removeOverlay({ id: o.id }); saveDrawings(); };
    if (isPosition(tool)) {
      for (const id of ['entry', 'stop', 'target']) {
        p<HTMLInputElement>(id).onchange = () => {
          const v = ['entry', 'stop', 'target'].map((i) => parseNumber(p<HTMLInputElement>(i).value)) as [number, number, number];
          if (v.includes(null as never) || !sidesOk(tool, ...v)) { p('text').innerHTML = `<b class="down">${tool === 'long' ? 'Bei Long liegt der Stop unter und das Ziel über dem Einstieg.' : 'Bei Short liegt der Stop über und das Ziel unter dem Einstieg.'}</b>`; return; }
          move(o, v);
        };
      }
      p('rule').onclick = () => { const t = ruleTarget(o); if (t) move(o, [prices(o)[0], prices(o)[1], t]); };
      if (linesOn()) p('test').onclick = () => {
        const now = Date.now(), [entry, stopAt, target] = prices(o), t = createTest({ side: tool, time: o.points[0]!.timestamp!, entry, stop: stopAt, target }, linesNow(get('linien', now).data, now), journal.tests, now, crypto.randomUUID());
        const bad = typeof t === 'string' ? t : journal.putTest(t) ? '' : journal.problem;
        p('saved').innerHTML = bad ? `<b class="warnt">${esc(bad)}</b>` : `Im Journal gespeichert${(t as Retest).late ? ', als nachträglich markiert' : ''}. <button type="button" class="link">Ansehen</button>`;
        const see = p('saved').querySelector('button');
        if (see) see.onclick = () => { document.body.classList.remove('full'); onTests(); };
      };
      if (!viewOn()) p('check').onclick = () => { // der Rechner nimmt Kurse vom Spotmarkt
        const [entry, stopAt, target] = prices(o);
        document.body.classList.remove('full');
        onCheck({ coin: settings.coin, side: tool, entry, stop: stopAt, target });
      };
    } else {
      panel.querySelectorAll<HTMLElement>('[data-color]').forEach((b, i) => {
        b.style.color = PALETTE[i]!;
        b.onclick = () => { chart.overrideOverlay({ id: o.id, extendData: { ...o.extendData, color: i }, styles: styleOf(i) }); saveDrawings(); paintPanel(); };
      });
      const text = panel.querySelector<HTMLInputElement>('#p-note');
      if (text) {
        text.value = o.extendData.text;
        text.oninput = () => chart.overrideOverlay({ id: o.id, extendData: { ...o.extendData, text: text.value.trim() } });
        text.onchange = () => saveDrawings();
      }
    }
    paintPanel();
  }
  function move(o: Overlay<Extra>, v: [number, number, number]): void {
    chart.overrideOverlay({ id: o.id, points: o.points.map((p, i) => ({ timestamp: p.timestamp, value: roundTick(v[i]!) })) });
    saveDrawings();
    paintPanel();
  }
  const ruleTarget = (o: Overlay<Extra>) => {
    const [entry, stopAt] = prices(o), side = o.name as Side;
    return targetForRule({ side, entry, stop: stopAt, target: null, account: null, riskPct: null, fees: context.fees(side), tick: context.tick });
  };
  function paintPanel(): void {
    const o = selected;
    if (!o) return;
    const tool = o.name as Tool;
    if (!isPosition(tool)) { press('[data-color]', (b) => Number(b.dataset.color) === o.extendData.color); return; }
    const v = prices(o), money = moneyIn(cur()), q = position(tool, ...v, context.fees(tool)), t = ruleTarget(o);
    ['entry', 'stop', 'target'].forEach((id, i) => { const el = panel.querySelector<HTMLInputElement>(`#p-${id}`)!; if (el !== document.activeElement || !panel.contains(document.activeElement)) el.value = dec(v[i]!, context.tick); });
    panel.querySelector('#p-text')!.innerHTML = q
      ? `Stop ${plus(q.stopPct)}, Ziel ${plus(q.targetPct)}. CRV ${ratio(q.crv)}, nach Gebühren <b class="${q.ok ? 'up' : 'down'}">${ratio(q.net)}</b>. ${q.ok ? 'Regel 1 : 2 erfüllt.' : 'Regel 1 : 2 nicht erfüllt.'}${tool === 'short' ? ' Short geht nur mit Margin.' : ''}`
      : 'Die Gebühren im Rechner fehlen oder sind ungültig.';
    const rule = panel.querySelector<HTMLButtonElement>('#p-rule')!;
    rule.disabled = !t || t === v[2];
    rule.textContent = t ? `1 : 2 bei ${money(t, context.tick)}` : '1 : 2 nicht möglich';
  }

  // ---- Anzeige rundherum ----
  function paintBar(): void {
    $('.favs').innerHTML = settings.favorites.map((t) => `<button type="button" class="round" data-tool="${t}" aria-label="${TOOLS[t].name}" aria-pressed="${drawing?.tool === t}">${svg(ICONS[t])}</button>`).join('') || '<p>Noch keine Favoriten</p>';
    $<HTMLButtonElement>('#chart-undo').disabled = !undo[key]?.length;
    hint.hidden = mask.hidden = !drawing;
    if (!drawing) return;
    const main = chart.getSize('candle_pane', 'main')!, need = TOOLS[drawing.tool].points, n = drawing.points.length;
    Object.assign(mask.style, { left: `${main.left}px`, top: `${main.top}px`, width: `${main.width}px`, height: `${main.height}px` });
    mask.innerHTML = '<i></i>'.repeat(n);
    [...mask.children].forEach((d, i) => Object.assign((d as HTMLElement).style, { left: `${drawing!.points[i]!.x}px`, top: `${drawing!.points[i]!.y}px` }));
    hint.querySelector('span')!.textContent = isPosition(drawing.tool) ? 'Einstieg antippen' : need === 0 ? 'Mit dem Finger zeichnen' : need === 1 ? 'Stelle antippen' : `Punkt ${n + 1} von ${need} antippen`;
  }
  function paintInfo(): void {
    const last = bars.at(-1), now = Date.now(), el = $('#chart-state');
    $('#chart-price').textContent = last ? moneyIn(cur())(last.close, context.tick) : DASH;
    $('#chart-pair').textContent = futuresOn() ? COINS[settings.coin].future : `${COINS[settings.coin].symbol}/${cur().toUpperCase()}`;
    const bad = state.failed && !state.live;
    el.className = state.live ? 'live' : bad ? 'bad' : '';
    const from = futuresOn() ? 'Kraken Futures' : 'Kraken';
    el.textContent = state.live ? `Live, ${from}` : bad ? (state.time ? `Veraltet, Stand ${clock(state.time, now)}` : `${from} nicht erreichbar`) : state.time ? `${from}, ${age(state.time, now)}` : 'Lädt …';
  }

  // ---- Laden ----
  function load(): void {
    stop?.();
    const coin = COINS[settings.coin], was = special, mode = `${viewOn()} ${trendDay()}`, view = viewOn(), on = futuresOn();
    special = on;
    key = spotKey();
    bars = [];
    state = { live: false, failed: false, time: null };
    Object.assign(context, { tick: on ? coin.perpDigits : coin.tick, sign: cur() === 'usd' ? '$' : '€' });
    press('[data-chart-coin]', (b) => b.dataset.chartCoin === settings.coin);
    press('[data-frame]', (b) => b.dataset.frame === settings.frame);
    chart.setSymbol({ ticker: on ? coin.future : coin.symbol, pricePrecision: on ? coin.perpDigits : coin.tick, volumePrecision: 2 });
    chart.setPeriod(PERIODS[settings.frame]);
    paintChoice();
    $('#lines-card').hidden = !view;
    const foot = footOn();
    $('#foot-card').hidden = $('#foot-jump').hidden = !foot;
    root.classList.toggle('with-foot', foot);
    root.classList.toggle('with-lines', view);
    showCurrency();
    for (const id of ['#chart-indicators', '#chart-eye']) $<HTMLButtonElement>(id).disabled = view;
    if (on !== was) {
      if (on) space = chart.getBarSpace().bar; else chart.setBarSpace(space);
      chart.setOffsetRightDistance(48);
    }
    trendNow = null;
    if (trendOn() || mode !== wasMode) { applyIndicators(); wasMode = mode; }
    fitted = false;
    chart.removeOverlay({ groupId: 'levels' });
    chart.removeOverlay({ groupId: 'gaps' });
    chart.removeOverlay({ groupId: 'trend' });
    drawnLevels = drawnGaps = drawnTrend = '';
    drawnFrom = '';
    showDrawings();
    listen();
  }
  /** Kraken Futures gibt es nur in Dollar, deshalb ist die Wahl € / $ dann weg. */
  const showCurrency = () => { if (!root.hidden) document.getElementById('currency')!.hidden = viewOn(); };
  /** Holt fehlende Kerzen und hört dann live zu. Die Ansicht bleibt, wie sie ist. */
  function listen(): void {
    stop?.();
    stopFoot?.();
    stopFoot = footOn() ? openFootprint($('#foot-card'), cur(), linesOn(), (n) => { footStep = n; }) : null;
    readFees();
    paintInfo();
    const daily = () => { void refresh(); futures = openFutures(updateTrend, COINS[settings.coin].future, '1d'); updateTrend(); }, end = () => { futures?.close(); futures = null; };
    if (trendDay()) { stop = end; daily(); return; }
    if (linesOn()) { futures = openFutures(updateLines); stop = () => { futures?.close(); futures = null; }; updateLines(); return; }
    const feed = openFeed({
      coin: settings.coin, currency: cur(), minutes: FRAMES[settings.frame], last: () => bars.at(-1)?.timestamp,
      onAll: (list) => { bars = list; chart.resetData(); chart.scrollToRealTime(); updateTrend(); },
      onNew: (list) => { for (const c of list) { if (c.timestamp === bars.at(-1)?.timestamp) bars[bars.length - 1] = c; else bars.push(c); push?.(c); } paintInfo(); updateTrend(); },
      onState: (s) => { state = s; paintInfo(); },
    });
    stop = () => { feed(); end(); };
    if (trendOn()) daily(); // die laufende Tageskerze zeigt, ob der Not-Stop heute berührt wurde
  }

  // ---- Linien von gestern ----
  let futures: FuturesFeed | null = null, special = false, space = 10, fitted = false, drawnLevels = '', drawnGaps = '';
  const berlin = new Intl.DateTimeFormat('de-DE', { timeZone: 'Europe/Berlin', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
  const span = (a: number, b: number) => { const [x, y] = [berlin.format(a), berlin.format(b)]; return `${x} bis ${x.split(', ')[0] === y.split(', ')[0] ? y.split(', ')[1] : y} Uhr`; };
  const utcDay = (t: number) => new Date(t).toISOString().slice(0, 10).split('-').reverse().join('.');
  /** Kerzen von Kraken Futures einspielen, die Ansicht bleibt stehen. */
  function show(next: Candle[], first: () => boolean): void {
    const old = bars, same = (a: Candle, b?: Candle) => !!b && a.timestamp === b.timestamp && a.open === b.open && a.high === b.high && a.low === b.low && a.close === b.close && a.volume === b.volume;
    bars = next;
    // Nur hinten etwas Neues: anhängen. Sonst (Lücke gefüllt, neuer Tag) alles neu.
    if (old.length && next.length >= old.length && old.slice(0, -1).every((c, i) => same(c, next[i])) && old.at(-1)!.timestamp === next[old.length - 1]!.timestamp) {
      next.slice(old.length - 1).forEach((c, i) => { if (i || !same(c, old.at(-1))) push?.(c); });
    } else if (old.length || next.length) {
      const { realTo } = chart.getVisibleRange(), edge = realTo < old.length ? old[realTo - 1]?.timestamp : undefined; // letzte sichtbare Kerze
      chart.resetData();
      if (fitted && edge) chart.scrollToDataIndex(Math.max(0, next.findIndex((c) => c.timestamp >= edge)));
    }
    if (!fitted && next.length) fitted = first();
  }
  /** Alles neu aus Datei und Live-Kerzen. Zoomen und Schieben kommt hier nicht vor, die Preise sind fest. */
  function updateLines(): void {
    if (!futures || !linesOn()) return;
    const now = Date.now(), v = get('linien', now), file = v.data, next = file ? merge(file.bars, futures.bars(), now) : [];
    show(next, fit);
    const last = next.at(-1), live = futures.live() && last?.timestamp === Math.floor(now / 900_000) * 900_000;
    state = { live, failed: !live && (!!futures.time() || v.failed || !!file), time: last ? Math.min(last.timestamp + 900_000, futures.time() !== null && last.timestamp + 900_000 > now ? futures.time()! : Infinity) : null };
    paintInfo();
    const l = linesNow(file, now), all = file ? gaps(next, now) : [];
    const levels: Level[] = l ? [{ name: 'VAH', price: l.vah, color: '#a26bff', place: 'above' }, { name: 'VAL', price: l.val, color: '#a26bff', place: 'below' }, { name: 'POC', price: l.poc, color: '#ff9500', place: 'on' }] : [];
    const first = next[0]?.timestamp ?? 0, levelKey = JSON.stringify([levels, first]), gapKey = JSON.stringify([all, next.length]);
    if (levelKey !== drawnLevels) {
      drawnLevels = levelKey;
      chart.removeOverlay({ groupId: 'levels' });
      if (first) for (const x of levels) chart.createOverlay({ name: 'level', groupId: 'levels', lock: true, points: [{ timestamp: first, value: x.price }], extendData: x });
    }
    if (gapKey !== drawnGaps) {
      drawnGaps = gapKey;
      chart.removeOverlay({ groupId: 'gaps' });
      for (const [i, g] of all.entries()) if (!g.end) chart.createOverlay({ name: 'gap', groupId: 'gaps', lock: true, points: [{ timestamp: g.to, value: next.find((c) => c.timestamp === g.to)!.low }], extendData: { count: g.count, row: i % 3 } });
    }
    paintLines();
  }
  /** Startansicht: gestern und heute ganz im Bild. */
  function fit(count = bars.length): boolean {
    const width = chart.getSize('candle_pane', 'main')?.width ?? 0;
    if (width < 60) return false;
    chart.setBarSpace(Math.max(1, Math.min(10, (width - 24) / count)));
    chart.setOffsetRightDistance(12);
    chart.scrollToRealTime();
    return true;
  }
  function paintLines(): void {
    const now = Date.now(), v = get('linien', now), file = v.data, l = linesNow(file, now), day = utcDay(yesterday(now)), stopped = stoppedSince(file, now), money = moneyIn('usd');
    const loading = !file && !v.failed;
    $('#lines-short').innerHTML = l ? `${day.slice(0, 6)} <span>${formName(l.form)}</span>` : loading ? 'lädt …' : 'keine aktuellen Daten';
    $('#lines-short').className = l || loading ? '' : 'bad';
    const why = !file ? 'Die Datei ist gerade nicht erreichbar. Die App versucht es weiter.' : file.day === yesterday(now) && file.missing ? `Für den ${day} fehlen bei Kraken ${file.missing} Minuten. Ohne vollständigen Tag gibt es keine Linien.`
      : `Die Linien vom ${day} sind noch nicht berechnet. Das passiert automatisch nach 0 Uhr UTC, oft mit Verspätung.`;
    const missing = file ? gaps(bars, now) : [];
    const html = `<h2>Linien vom ${day}</h2>${l
      ? `<div class="row"><span><i class="line poc"></i>POC</span><b>${money(l.poc, 0)}</b></div><div class="row"><span><i class="line"></i>VAH</span><b>${money(l.vah, 0)}</b></div><div class="row"><span><i class="line"></i>VAL</span><b>${money(l.val, 0)}</b></div>
        <p><b>${formName(l.form)}.</b> ${reason(l)}</p>`
      : loading ? '<p>Wird geladen …</p>' : `<p><b>Keine aktuellen Daten.</b> ${why}</p>`}
      ${stopped ? stoppedHtml(stopped, now) : ''}
      ${missing.length ? `<p class="warnt">Es fehlen Kerzen: ${missing.map((g) => span(g.from, g.to)).join('; ')}. Sie kommen mit einer der nächsten Aktualisierungen.</p>` : ''}
      <p class="fine">Das Volumenprofil ist eine Näherung aus 1-Minuten-Kerzen. Ein Tag geht von 0 bis 24 Uhr UTC. Indikatoren sind in dieser Ansicht aus.${file ? `<br>Quelle: Kraken Futures (${PRODUCT}), ${clock(file.checked, now)}, ${age(file.checked, now)}` : ''}</p>`;
    const card = $('#lines-card');
    if (card.dataset.html !== html) { card.innerHTML = html; card.dataset.html = html; }
  }

  // ---- Trendfolge ----
  let trendNow: TrendView | null = null, wasMode = '', drawnTrend = '', drawnFrom = '';
  function trendIndicator(): void {
    chart.removeIndicator({ name: 'TREND' });
    const data = get('trend').data, v = trendNow;
    if (!data || !v) return;
    const { all } = played(data, settings.coin), p = v.position, from = v.marks ? v.last.t - 19 * 86400 : p ? p.t : Infinity;
    const marks = v.marks ? [v.marks.high20, v.marks.low20, v.marks.ema200] : p ? [p.entry, p.stop, ...v.steps.slice(-1).map((s) => s[1])] : [];
    const none = { style: 'solid' as const, smooth: false, size: 0, dashedValue: [2, 2], color: 'transparent' };
    chart.createIndicator({ name: 'TREND', paneId: 'candle_pane', extendData: { ema: Object.fromEntries(v.marks ? all.flatMap((f) => (f ? [[f.t * 1000, f.ema200]] : [])) : []), marks, from: from * 1000 }, styles: { lines: [{ ...none, size: 2, color: '#a26bff' }, none, none], tooltip: { showRule: 'none' } } } as never, true);
  }
  /** Alles neu aus Tageskerzen und laufender Kerze. Die Marken hängen nur an abgeschlossenen Tagen, nie am Zoom. */
  function updateTrend(): void {
    if (!futures || !trendOn()) return;
    const now = Date.now(), src = get('trend', now), coin = settings.coin, data = src.data, day = Math.floor(now / 86_400_000) * 86_400_000, live = futures.bars().find((c) => c.timestamp === day) ?? null;
    const v = data ? trendView(data, coin, now, live) : null, p = v?.position ?? null;
    trendNow = v;
    const own = trendDay();
    if (own) show(data ? dayCandles(data.coins[coin], futures.bars(), now) : [], () => fit(Math.max(58, p ? (day / 1000 - p.t) / 86400 + 14 : 0)));
    const last = bars.at(-1), on = futures.live() && !!live;
    if (own) state = { live: on, failed: !on && (!!futures.time() || src.failed || !!data), time: last ? (live ? futures.time() : last.timestamp + 86_400_000) : null };
    paintInfo();

    const TEXT = context.text, marks: TrendMark[] = v?.marks
      ? [{ name: 'EMA200', price: v.marks.ema200, color: '#a26bff', from: 0, curve: own }, { name: '20-Tage-Hoch', price: v.marks.high20, color: '#2f8fff', from: (v.last.t - 19 * 86400) * 1000, pale: v.marks.side !== 'long' }, { name: '20-Tage-Tief', price: v.marks.low20, color: '#2f8fff', from: (v.last.t - 19 * 86400) * 1000, pale: v.marks.side !== 'short', below: true }]
      : p ? [{ name: 'Not-Stop', price: p.stop, color: '#f0525f', from: (p.t + 86400) * 1000, below: p.side === 'long' }, ...(v!.steps.length ? [{ name: '10-Tage-Marke', price: v!.steps.at(-1)![1], color: '#ff9500', from: 0, below: p.side === 'long' }] : []), { name: 'Einstieg', price: p.entry, color: TEXT, from: (p.t + 86400) * 1000, dashed: true, below: p.side === 'short' }] : [];
    const drawing: TrendDrawing = { marks, steps: (v?.steps ?? []).map(([t, x]) => [t * 1000, x]), step: FRAMES[settings.frame] * 60_000, digits: COINS[coin].perpDigits, ema: !own && v?.marks ? played(data!, coin).all.flatMap((f): [number, number][] => (f ? [[(f.t + 86400) * 1000, f.ema200]] : [])) : [], running: own && live ? { t: day, text: `${dayOf(day / 1000)} noch nicht geschlossen` } : null, last: last?.close ?? null };
    const missing = own && v && live ? Math.max(0, bars.findIndex((c) => c.timestamp === day) - 1) : 0, gap = missing ? (day - bars[missing]!.timestamp) / 86_400_000 - 1 : 0;
    const nextKey = JSON.stringify([{ ...drawing, ema: drawing.ema.at(-1) }, gap, bars[0]?.timestamp]), from = v ? `${src.time} ${v.fresh}` : '';
    if (own && from !== drawnFrom) { drawnFrom = from; trendIndicator(); }
    if (nextKey !== drawnTrend) {
      drawnTrend = nextKey;
      if (!chart.overrideOverlay({ id: 'trend', extendData: drawing }) && last) chart.createOverlay({ name: 'trend', id: 'trend', groupId: 'trend', lock: true, points: [{ timestamp: bars[0]!.timestamp, value: bars[0]!.close }], extendData: drawing });
      chart.removeOverlay({ groupId: 'gaps' });
      if (gap && live) chart.createOverlay({ name: 'gap', groupId: 'gaps', lock: true, points: [{ timestamp: day, value: live.low }], extendData: { count: gap, row: 1 } });
    }
    const loading = !data && !src.failed, short = trendShort(v, loading), html = trendCard(v, coin, [...journal.trades], loading, src.time, now, trendStanding, own ? null : { pair: `${COINS[coin].symbol}/USD`, frame: settings.frame }), card = $('#lines-card');
    $('#lines-short').textContent = short.text;
    $('#lines-short').className = short.bad ? 'bad' : '';
    if (card.dataset.html === html) return;
    card.innerHTML = html;
    card.dataset.html = html;
    const take = card.querySelector<HTMLButtonElement>('#trend-take');
    if (take) take.onclick = () => { document.body.classList.remove('full'); onLage(settings.coin); };
  }

  // ---- Auswahl ----
  const choice = $<HTMLButtonElement>('#lines-switch'), menu = $('#view-menu');
  function paintChoice(): void {
    const on = viewOn(), v = VIEWS[settings.view];
    choice.querySelector('span')!.textContent = settings.view === 'aus' ? 'Anzeige: Aus' : v.name;
    choice.classList.toggle('on', on);
    const card = $('#lines-card'), short = $('#lines-short');
    card.innerHTML = card.dataset.html = '';
    short.className = '';
    short.textContent = on || !v.frame ? '' : viewFits(settings.view, settings.coin) ? `nur ${v.frame}` : 'nur BTC, 15m'; // gemerkt, passt aber gerade nicht
    short.hidden = settings.view === 'aus';
  }
  function closeMenu(focus = false): void {
    if (menu.hidden) return;
    menu.hidden = true;
    choice.setAttribute('aria-expanded', 'false');
    if (focus) choice.focus({ preventScroll: true });
  }
  choice.onclick = () => {
    if (!menu.hidden) return closeMenu();
    menu.innerHTML = (Object.keys(VIEWS) as View[]).map((id) => `<button type="button" role="menuitemradio" data-view="${id}" aria-checked="${settings.view === id}" ${viewFits(id, settings.coin) ? '' : 'disabled'}><i aria-hidden="true"></i><span>${VIEWS[id].name}<small>${VIEWS[id].small}</small></span></button>`).join('');
    menu.hidden = false;
    choice.setAttribute('aria-expanded', 'true');
    menu.querySelector<HTMLElement>('[aria-checked=true]:not(:disabled),button:not(:disabled)')!.focus({ preventScroll: true });
  };
  menu.onclick = (e) => {
    const id = (e.target as Element).closest<HTMLElement>('[data-view]')?.dataset.view as View | undefined;
    if (!id || !viewFits(id, settings.coin)) return;
    settings.view = id;
    settings.frame = VIEWS[id].frame ?? settings.frame;
    keep();
    closeMenu(true);
    load();
  };
  menu.onkeydown = (e) => {
    const all = [...menu.querySelectorAll<HTMLElement>('button:not(:disabled)')], step = { ArrowDown: 1, ArrowUp: -1 }[e.key];
    if (e.key === 'Escape') closeMenu(true);
    else if (e.key === 'Tab') closeMenu();
    else if (step) { e.preventDefault(); all.at((all.indexOf(document.activeElement as HTMLElement) + step) % all.length)!.focus(); }
  };
  document.addEventListener('pointerdown', (e) => { if (!(e.target as Element).closest?.('#view-menu,#lines-switch')) closeMenu(); });

  function readFees(): void {
    const { fees, spot } = savedSettings(settings.coin, linesOn() ? 'futures' : undefined);
    context.fees = (side) => effectiveFees({ fees, mode: spot && side === 'long' ? 'spot' : 'margin' } as TradeInput);
  }

  // ---- Blätter ----
  const pressed = (on: boolean) => `aria-pressed="${on}"`;
  function indicatorSheet(): void {
    const below = settings.indicators.filter((i) => INDICATORS[i].below).length;
    const chips = (kind: 'ema' | 'sma') => `<div class="chips">${AVERAGES.map((n) => `<button type="button" data-${kind}="${n}" ${pressed(settings[kind].includes(n))}>${n}</button>`).join('')}</div>`;
    sheet.innerHTML = `<h2>Indikatoren${round('sheet-close', 'Schließen', SIGNS.close)}</h2>
      <h3>EMA</h3>${chips('ema')}<h3>SMA, gestrichelt</h3>${chips('sma')}<h3>Weitere</h3>
      ${(Object.entries(INDICATORS) as [IndicatorId, (typeof INDICATORS)[IndicatorId]][]).map(([id, x]) => `<label class="check"><input type="checkbox" data-ind="${id}" ${settings.indicators.includes(id) ? 'checked' : ''} ${x.below && below >= MAX_BELOW && !settings.indicators.includes(id) ? 'disabled' : ''}><span>${x.name} <small>${x.params.join(', ')}</small></span></label>`).join('')}
      <p class="fine">Unter dem Chart ist Platz für ${MAX_BELOW} Indikatoren.</p>`;
    sheet.onchange = (e) => {
      const id = (e.target as HTMLElement).dataset.ind as IndicatorId | undefined;
      if (id) changeIndicators(() => { settings.indicators = toggle(settings.indicators, id); });
    };
    sheet.onclick = (e) => {
      const b = (e.target as Element).closest<HTMLElement>('button');
      if (e.target === sheet || b?.id === 'sheet-close') return sheet.close();
      for (const kind of ['ema', 'sma'] as const) if (b?.dataset[kind]) changeIndicators(() => { settings[kind] = toggle(settings[kind], Number(b.dataset[kind])); });
    };
  }
  const toggle = <T>(all: T[], x: T) => (all.includes(x) ? all.filter((y) => y !== x) : [...all, x]);
  function changeIndicators(change: () => void): void {
    change();
    settings.hidden = false;
    keep();
    applyIndicators();
    repaint(indicatorSheet);
  }
  /** Blatt neu zeichnen, ohne nach oben zu springen und ohne den Fokus zu verlieren. */
  function repaint(draw: () => void): void {
    const top = sheet.scrollTop, a = document.activeElement as HTMLElement | null, [name, value] = Object.entries(a?.dataset ?? {})[0] ?? [];
    draw();
    sheet.scrollTop = top;
    if (name) sheet.querySelector<HTMLElement>(`[data-${name}="${value}"]`)?.focus({ preventScroll: true });
  }
  function toolSheet(): void {
    const row = (t: Tool) => `<div class="tool"><button type="button" data-tool="${t}">${svg(ICONS[t])}${TOOLS[t].name}</button><button type="button" class="star" data-star="${t}" ${pressed(settings.favorites.includes(t))} aria-label="${TOOLS[t].name} als Favorit">${settings.favorites.includes(t) ? '★' : '☆'}</button></div>`;
    const rest = (Object.keys(TOOLS) as Tool[]).filter((t) => !settings.favorites.includes(t)), n = (store[key] ?? []).length;
    sheet.innerHTML = `<h2>Werkzeuge${round('sheet-close', 'Schließen', SIGNS.close)}</h2>
      <h3>Meine Favoriten</h3>${settings.favorites.map(row).join('') || '<p>Tippe auf einen Stern. Favoriten liegen direkt unter dem Chart.</p>'}
      ${rest.length ? `<h3>Weitere</h3>${rest.map(row).join('')}` : ''}
      <button type="button" class="button main danger" id="sheet-clear" ${n ? '' : 'disabled'}>Alle Zeichnungen löschen (${esc(COINS[settings.coin].name)}: ${n})</button>`;
    sheet.onchange = null;
    sheet.onclick = (e) => {
      const b = (e.target as Element).closest<HTMLElement>('button');
      if (e.target === sheet || b?.id === 'sheet-close') return sheet.close();
      if (b?.dataset.star) {
        settings.favorites = toggle(settings.favorites, b.dataset.star as Tool);
        keep();
        paintBar();
        repaint(toolSheet);
      } else if (b?.dataset.tool) start(b.dataset.tool as Tool);
      else if (b?.id === 'sheet-clear') { // lässt sich mit „Rückgängig“ zurückholen
        select(null);
        chart.removeOverlay({ groupId: 'mine' });
        saveDrawings();
        sheet.close();
      }
    };
  }
  const openSheet = (draw: () => void) => { select(null); cancel(); draw(); sheet.showModal(); sheet.scrollTop = 0; };

  $('#foot-jump').onclick = () => $('#foot-card').scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'end' });
  $('#foot-help').onclick = () => openSheet(() => {
    sheet.innerHTML = `<h2>Footprint lesen${round('sheet-close', 'Schließen', SIGNS.close)}</h2>${footprintHelp(footStep, cur(), linesOn())}`;
    sheet.onchange = null;
    sheet.onclick = (e) => { if (e.target === sheet || (e.target as Element).closest('#sheet-close')) sheet.close(); };
  });
  $('#chart-indicators').onclick = () => openSheet(indicatorSheet);
  $('#chart-tools').onclick = () => openSheet(toolSheet);
  $('#chart-eye').onclick = () => { settings.hidden = !settings.hidden; keep(); applyIndicators(); };
  $('#chart-full').onclick = () => { press('#chart-full', () => document.body.classList.toggle('full')); };
  $('#chart-now').onclick = () => chart.scrollToRealTime(200);
  $('#chart-undo').onclick = () => {
    const last = undo[key]?.pop();
    if (last === undefined) return;
    store[key] = JSON.parse(last) as Drawing[];
    writeLocal(DRAWINGS, store);
    showDrawings();
  };
  hint.querySelector('button')!.onclick = cancel;
  $('.favs').onclick = (e) => {
    const t = (e.target as Element).closest<HTMLElement>('[data-tool]')?.dataset.tool as Tool | undefined;
    if (t) { if (drawing?.tool === t) cancel(); else start(t); }
  };
  root.querySelectorAll<HTMLElement>('[data-chart-coin]').forEach((b) => { b.onclick = () => { settings.coin = b.dataset.chartCoin as Coin; keep(); load(); }; });
  root.querySelectorAll<HTMLElement>('[data-frame]').forEach((b) => { b.onclick = () => { settings.frame = b.dataset.frame as Frame; keep(); load(); }; });
  chart.subscribeAction('onVisibleRangeChange', () => { $('#chart-now').hidden = !bars.length || chart.getVisibleRange().to >= bars.length; });

  // Fast ohne Breite (kurz beim Umbauen der Seite) verliert der Chart seine rechte Kante, deshalb dann nichts tun.
  new ResizeObserver(() => { if (!canvas.clientHeight || canvas.clientWidth < 100) return; chart.resize(); fitPanes(); }).observe(canvas);
  new MutationObserver(() => { paintTheme(); applyIndicators(); }).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
  onChange(() => { if (open && key !== spotKey()) load(); else if (open) { updateLines(); updateTrend(); } });
  needTrend(() => open && trendOn());
  paintTheme();
  applyIndicators();

  shown = (next) => {
    if (next === open) return;
    open = next;
    if (open) { showCurrency(); if (key === spotKey() && bars.length) listen(); else load(); return; }
    stop?.();
    stop = null;
    stopFoot?.();
    stopFoot = null;
    closeMenu();
    if (root.hidden) { sheet.close(); select(null); cancel(); document.body.classList.remove('full'); press('#chart-full', () => false); }
  };
}
