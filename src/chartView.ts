// Der Chart-Tab. Wird erst beim Öffnen geladen, samt Chart-Baukasten.
import { init, registerLocale, type Chart, type Overlay, type OverlayCreate, type Period, type YAxisOverride } from 'klinecharts';
import { parseNumber, targetForRule, type Side } from './calc';
import { chartTrade, savedAccount, type Idea } from './calculator';
import { chartMarks } from './calendar';
import { openBar } from './chartBar';
import { pastStart, practice, toolTrade, type Practice } from './practice';
import { drawings as store, followJournal, keepDrawings } from './drawings';
import { openFeed, type FeedState } from './chartFeed';
import { footprintHelp, openFootprint } from './footprintView';
import { openFutures, type FuturesFeed } from './futuresFeed';
import { extension, include, retracement } from './fib';
import { finer } from './profile';
import { fineCandles } from './profileFeed';
import { CHECKED, hoursOn, longText, MARKETS, nextSpecial, shortText, status } from './markets';
import { formName, gaps, linesNow, type Gap, merge, PRODUCT, reason, stoppedSince, yesterday } from './linien';
import { MARKET_LINE, context, type Dot, inView, plus, register, roundTick, type Extra, type Level, type NewsDrawing, type Reviewed, type TrendDrawing, type TrendMark, seen } from './chartOverlays';
import { AVERAGES, bigNumber, COLORS, FRAMES, german, INDICATORS, isDrawing, GROUPS, isPosition, MAX_BELOW, MAX_PATH, DENSE, dayBefore, daysFrame, daysView, midnight, paneHeight, position, pull, ratio, readSettings, sidesOk, TOOLS, untilClose, viewFits, VIEWS, type Candle, type Days, type Drawing, type Frame, type IndicatorId, type Tool, type View } from './chartTools';
import { COINS, type Coin, type Currency } from './coins';
import { inR } from './balance';
import { resultOf, type Trade } from './journal';
import { journal } from './journalStore';
import { around, frameFor, spanOf } from './review';
import { day } from './statsView';
import { create as createTest, type Retest } from './retest';
import { age, clock, DASH, dec, esc, moneyIn } from './format';
import { stoppedHtml } from './market';
import { currency, get, needCandles, needTrend, onChange, readLocal, refresh, writeLocal } from './store';
import { openTouch, type Spot } from './touch';
import { dayOf, trendCard, trendShort } from './trendCard';
import { dayCandles, trendView, widen } from './trendChart';

const SETTINGS = 'chart-v1';
const PALETTE = ['#2f8fff', '#f2a900', '#12b886', '#f0525f', '#a26bff'];
const LINES: Record<number, string> = { 9: '#f0525f', 20: '#2f8fff', 50: '#f2a900', 100: '#12b886', 200: '#a26bff' };
const PERIODS: Record<Frame, Period> = { '1m': { type: 'minute', span: 1 }, '5m': { type: 'minute', span: 5 }, '15m': { type: 'minute', span: 15 }, '1h': { type: 'hour', span: 1 }, '4h': { type: 'hour', span: 4 }, '1T': { type: 'day', span: 1 }, '1W': { type: 'week', span: 1 } };
const svg = (d: string) => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg>`;
const ICONS: Record<Tool, string> = {
  long: 'M4 14h16M4 19h16V5H4zM12 11V7M10 9l2-2 2 2', short: 'M4 10h16M4 19h16V5H4zM12 13v4M10 15l2 2 2-2',
  segment: 'M5 19 19 5M4 20h.01M20 4h.01', rayLine: 'M5 19 21 3M4 20h.01', straightLine: 'M3 21 21 3M9 15h.01M15 9h.01',
  horizontalStraightLine: 'M2 12h20', horizontalRayLine: 'M5 12h17M4 12h.01', verticalStraightLine: 'M12 2v20', parallelStraightLine: 'M3 15 17 3M7 21 21 9',
  arrow: 'M5 19 19 5M10 5h9v9', path: 'M3 17l5-8 5 5 7-9M15 5h5v5',
  fib: 'M3 4h18M3 9h18M3 14h18M3 20h18', fibExtension: 'M3 20 8 11l4 5M12 16h9M12 10h9M12 4h9', circle: 'M12 5a7 7 0 1 0 0 14 7 7 0 0 0 0-14', box: 'M4 6h16v12H4z', measure: 'M3 16 16 3l5 5L8 21zM9 10l2 2M12 7l2 2M6 13l2 2',
  brush: 'M4 20c3 0 3-4 6-6L19 5l-3-1-7 8c-3 2-4 4-5 8z', note: 'M5 6V4h14v2M12 4v16M9 20h6',
};
const EYE = 'M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12zM12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6';
const POINTS: Partial<Record<Tool, string[]>> = { fib: ['Anfang', 'Ende'], fibExtension: ['Anfang', 'Ende', 'Ansatz'] }; // so heißen die Punkte beim Setzen
type Point = { timestamp: number; value: number };
const SIGNS = { foot: 'M3 5h7M3 10h7M3 15h7M3 20h7M17 5v14M13 15l4 4 4-4', down: 'M12 5v14M6 13l6 6 6-6', pen: 'M4 20l4-1L19 8l-3-3L5 16zM14 7l3 3', grip: 'M9 6h.01M9 12h.01M9 18h.01M15 6h.01M15 12h.01M15 18h.01', back: 'M15 5l-7 7 7 7', list: 'M3 17l5-6 4 3 8-9M3 21h18', full: 'M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5', undo: 'M8 5 4 9l4 4M4 9h10a5 5 0 0 1 0 10h-3', now: 'M5 5l7 7-7 7M19 5v14', bin: 'M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13', close: 'M6 6l12 12M18 6 6 18', magnet: 'M5 4v8a7 7 0 0 0 14 0V4h-4v8a3 3 0 0 1-6 0V4zM5 8h4M15 8h4' };
const round = (id: string, name: string, d: string, more = '') => `<button type="button" class="round" id="${id}" aria-label="${name}" ${more}>${svg(d)}</button>`;

let shown: ((open: boolean) => void) | null = null, reviewed: ((t: Trade) => void) | null = null, wanted: ((c: Coin) => void) | null = null;
export const setOpen = (open: boolean) => shown?.(open);
/** Eine Übung oder einen offenen echten Trade aus dem Journal im Chart zeigen. Vor setOpen aufrufen. */
export const showTrade = (t: Trade) => reviewed?.(t);
/** Den Chart mit diesem Coin öffnen. Vor setOpen aufrufen. */
export const showCoin = (c: Coin) => wanted?.(c);

/** Wege aus dem Chart in die anderen Bereiche. account merkt den Kontostand im Rechner, trade zeigt einen Eintrag im Journal. */
export interface Ways { check: (idea: Idea) => void; tests: () => void; journal: () => void; account: (c: Currency, text: string) => void; trade: (id: string) => void }
export function mountChart(root: HTMLElement, go: Ways): void {
  const settings = readSettings(readLocal<unknown>(SETTINGS, null));
  const undo: Record<string, string[]> = {};

  const more = svg('M6 9l6 6 6-6');
  root.innerHTML = `<div id="chart-top"><div class="chart-row"><button type="button" id="chart-pick" class="drop" aria-expanded="false" aria-controls="pick-menu"><span></span>${more}</button>
        <p class="chart-info"><b id="chart-price"></b> <span id="chart-pair"></span><span id="chart-state"></span></p>${round('chart-full', 'Großansicht', SIGNS.full)}
        <div id="pick-menu" class="menu" hidden><div class="chart-row"><div class="switch" role="group" aria-label="Coin">${Object.entries(COINS).map(([id, c]) => `<button type="button" data-chart-coin="${id}" aria-label="${c.symbol}, ${c.name}">${c.symbol}</button>`).join('')}</div><div class="switch money" role="group" aria-label="Währung"><button type="button" data-chart-money="eur" aria-label="Euro">€</button><button type="button" data-chart-money="usd" aria-label="US-Dollar">$</button></div></div>
          <div class="switch" role="group" aria-label="Zeiteinheit">${Object.keys(FRAMES).map((f) => `<button type="button" data-frame="${f}">${f}</button>`).join('')}</div></div></div>
      <div class="chart-row" id="lines-row"><button type="button" id="lines-switch" class="drop" aria-haspopup="menu" aria-expanded="false" aria-controls="view-menu"><span></span>${more}</button><div id="view-menu" class="menu" role="menu" aria-label="Anzeige im Chart" hidden></div><div id="chart-days" class="switch" role="group" aria-label="Zeitraum"><button type="button" data-days="1" aria-label="Nur die letzten 24 Stunden zeigen"><span>1 Tag</span><i>24h</i></button><button type="button" data-days="2" aria-label="Nur die letzten 48 Stunden zeigen"><span>2 Tage</span><i>48h</i></button><button type="button" data-days="vortag" aria-label="Nur den Vortag zeigen, 0 bis 24 Uhr">Vortag</button></div><span id="lines-short" role="status"></span>${round('lines-jump', 'Einzelheiten unter dem Chart', SIGNS.down, 'hidden')}<button type="button" id="foot-jump" aria-label="Zum Footprint"><span>Footprint ↓</span>${svg(SIGNS.foot)}</button>
        <div id="review" hidden>${round('review-back', 'Zurück zum Journal', SIGNS.back)}<span></span></div>
        <div id="chart-marks">${round('chart-indicators', 'Indikatoren wählen', SIGNS.list)}${round('chart-eye', 'Indikatoren zeigen', EYE)}</div>${round('review-close', 'Trade ausblenden', SIGNS.close, 'hidden')}</div></div>
    <div class="chart-box"><div id="chart-canvas"></div><button type="button" id="chart-markets"></button><div id="chart-mask" hidden></div>${round('chart-now', 'Zum neuesten Kurs', SIGNS.now, 'hidden')}<button type="button" id="chart-auto" aria-label="Höhe wieder automatisch anpassen" hidden><span>Auto</span></button>
      <div id="chart-bar"><button type="button" id="bar-grip"></button><div class="favs" role="group" aria-label="Favoriten"></div>${round('chart-undo', 'Rückgängig', SIGNS.undo)}${round('chart-tools', 'Alle Werkzeuge', SIGNS.pen)}<div id="chart-hint" hidden><span role="status"></span>${round('hint-magnet', 'Magnet', SIGNS.magnet)}${round('hint-back', 'Letzten Punkt zurück', SIGNS.undo)}<button type="button" id="hint-done">Fertig</button>${round('hint-stop', 'Abbrechen', SIGNS.close)}</div></div></div>
    <section class="card" id="foot-card" hidden><h2>Footprint<small><span class="down">links verkauft</span><br><span class="up">rechts gekauft</span></small><button type="button" class="round" id="foot-help" aria-label="So liest du den Footprint">?</button></h2><div id="foot-body"></div></section>
    <section class="card" id="lines-card" hidden></section>
    <div id="selected" hidden></div><dialog id="sheet"></dialog>`;
  const $ = <T extends HTMLElement = HTMLElement>(q: string) => root.querySelector<T>(q)!;
  const pick = $('#chart-pick'), canvas = $('#chart-canvas'), panel = $('#selected'), sheet = $<HTMLDialogElement>('#sheet'), hint = $('#chart-hint');

  register();
  registerLocale('de-DE', { time: 'Zeit: ', open: 'O: ', high: 'H: ', low: 'T: ', close: 'S: ', volume: 'Vol: ', change: 'Änderung: ', turnover: 'Umsatz: ', second: 's', minute: 'm', hour: 'h', day: 'T', week: 'W', month: 'M', year: 'J' });
  const chart: Chart = init(canvas, {
    locale: 'de-DE', timezone: 'Europe/Berlin', thousandsSeparator: { sign: '.', format: german }, decimalFold: { format: String }, hotkey: { enabled: false }, layout: { barSpaceLimit: { min: DENSE } },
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
  const touch = openTouch(chart, canvas, { mask: $('#chart-mask'), grab: (at) => grab(at), snap: (at) => { const next = snap(at); if (pulled) pulled.price = next.hit ? next.point.value : null; return next.spot; } });
  /** „Auto“ steht nur da, solange die Preisachse von Hand gedehnt ist. */
  const paintAuto = () => { $('#chart-auto').hidden = !touch.manual(); };

  let stopFoot: (() => void) | null = null, footStep = 50;
  let open = false, stop: (() => void) | null = null, key = '', state: FeedState = { live: false, failed: false, time: null };
  let drawing: { tool: Tool; points: Point[]; aim: boolean; at?: { spot: Spot; point: Point; hit: boolean } } | null = null, // aim: mit dem Finger über das Kreuz, at: wo es steht
     selected: Overlay<Extra> | null = null, pulled: { index: number; price: number | null } | null = null; // pulled: Ziehpunkt am Finger und der Preis, an dem er eingerastet ist
  const keep = () => writeLocal(SETTINGS, settings);
  const press = (q: string, on: (b: HTMLElement) => boolean) => root.querySelectorAll<HTMLElement>(q).forEach((b) => b.setAttribute('aria-pressed', String(on(b))));
  /** Gewählt sind immer echte Handelspaare. In Dollar kommen die Anzeigen von Kraken Futures. Euro gibt es dort nicht, dann kommt alles vom Spotmarkt. */
  const cur = () => currency.value;
  const euro = () => cur() === 'eur';
  const linesOn = () => settings.view === 'linien' && settings.coin === 'btc' && settings.frame === '15m';
  const trendOn = () => settings.view === 'trend';
  const viewOn = () => linesOn() || trendOn();
  const trendDay = () => trendOn() && settings.frame === '1T';
  /** Kerzen von Kraken Futures. Andere Zeiteinheiten gibt Kraken nicht für Browser frei, dort sind es Kerzen vom Spotmarkt. */
  const futuresOn = () => !euro() && (linesOn() || trendDay());
  const testOn = () => linesOn() && !euro(); // Retest-Tests werden mit Futures-Kerzen gemessen
  const linesFile = () => (euro() ? 'linienEur' : 'linien') as 'linien' | 'linienEur';
  /** Der Footprint kommt immer vom Spotmarkt, auch unter den Futures-Kerzen. Das steht dort dabei. */
  const footOn = () => settings.coin === 'btc' && settings.frame === '15m';
  const spotKey = () => (futuresOn() ? `${settings.coin}-futures` : `${settings.coin}-${cur()}`);

  // ---- Farben ----
  function paintTheme(): void {
    const css = getComputedStyle(document.documentElement), c = (n: string) => css.getPropertyValue(`--${n}`).trim();
    const [text, dim, up, down, back, accent] = ['text', 'dim', 'up', 'down', 'bg', 'accent'].map(c) as [string, string, string, string, string, string];
    Object.assign(context, { up, down, text, dim, back, accent });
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
        tooltip: { showRule: 'follow_cross', offsetTop: 6 + MARKET_LINE, title: { show: false }, legend: { ...legend, defaultValue: DASH } },
      },
      indicator: {
        lines: colors.map((color) => ({ style: 'solid', smooth: false, size: 1.5, dashedValue: [2, 2], color })), bars: [{ style: 'fill', borderStyle: 'solid', borderSize: 1, borderDashedValue: [2, 2], upColor: `${up}99`, downColor: `${down}99`, noChangeColor: dim }],
        tooltip: { title: { ...legend, showParams: false }, legend: { ...legend, defaultValue: DASH } },
      },
      xAxis: axis, yAxis: axis, separator: { color: line, activeBackgroundColor: line }, crosshair: { horizontal: cross, vertical: cross },
      overlay: { point: { radius: 6, borderSize: 11, activeRadius: 7, activeBorderSize: 12, color: text }, text: { ...font, size: 12, color: '#fff' } },
    });
  }

  // ---- Indikatoren ----
  function applyIndicators(): void {
    chart.removeIndicator();
    press('#chart-eye', () => !settings.hidden);
    drawNews();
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
    feedProfile();
    fitPanes();
  }
  /** Volumen-Profil: feinere Kerzen für das, was gerade zu sehen ist. Bis sie da sind, rechnet es mit den Kerzen im Chart. */
  function feedProfile(): void {
    if (!open || !bars.length || settings.hidden || viewOn() || !settings.indicators.includes('VP')) return;
    const now = Date.now(), minutes = FRAMES[settings.frame], first = inView(chart)[0], step = first ? finer(minutes, first.timestamp, now) : null;
    const next = step && fineCandles(settings.coin, cur(), step, now, feedProfile);
    if (!next || next === context.fine) return;
    context.fine = next;
    chart.overrideIndicator({ name: 'VP', calcParams: [now] }); // neu zeichnen
  }
  /** Die Kerzen behalten immer mehr als die halbe Höhe. */
  function fitPanes(): void {
    const below = settings.hidden || viewOn() ? [] : settings.indicators.filter((i) => INDICATORS[i].below);
    for (const id of below) chart.setPaneOptions({ id: `pane-${id}`, minHeight: 30, height: paneHeight(canvas.clientWidth, canvas.clientHeight, below.length) });
  }

  // ---- Zeichnungen ----
  const styleOf = (color: number) => ({ line: { color: PALETTE[color]!, size: 2 }, point: { color: PALETTE[color]!, borderColor: `${PALETTE[color]}55`, activeColor: PALETTE[color]!, activeBorderColor: `${PALETTE[color]}77` } });
  const events: Partial<OverlayCreate<Extra>> = {
    onSelected: ({ overlay }) => select(overlay),
    onDeselected: ({ overlay }) => { chart.overrideOverlay({ id: overlay.id, lock: true }); if (selected?.id === overlay.id) select(null); },
    onPressedMoving: () => paintPanel(),
    onPressedMoveEnd: ({ overlay }) => { settle(overlay); saveDrawings(); paintPanel(); },
    onRightClick: (e) => (e as { preventDefault?: () => void }).preventDefault?.(),
  };
  /** Flächen liegen unter den Linien, sonst ließe sich darin nichts anderes mehr antippen. */
  const below = (tool: Tool) => (tool === 'fib' || tool === 'fibExtension' || tool === 'box' || tool === 'circle' ? { zLevel: -1 } : {});
  const mine = () => chart.getOverlays({ groupId: 'mine' }).filter((o) => o.currentStep === -1) as Overlay<Extra>[];
  /** Eine eingetragene Übung hält ihr Werkzeug fest, solange sie offen ist. Sonst passt es nicht mehr zum Journal. */
  const held = (tool: Tool, values: number[]) => isPosition(tool) && !!toolTrade(journal.trades, settings.coin, cur(), tool, values);
  const current = (): Drawing[] => mine().map((o) => ({ id: o.id, tool: o.name as Tool, color: o.extendData.color, text: o.extendData.text, points: o.points.map((p) => ({ t: p.timestamp!, v: p.value! })), ...(o.extendData.wide ? { wide: true } : {}) })).filter(isDrawing);
  function saveDrawings(remember = true): void {
    const next = current(), before = JSON.stringify(store[key] ?? []);
    if (before === JSON.stringify(next)) return;
    if (remember) undo[key] = [...(undo[key] ?? []), before].slice(-30);
    store[key] = next;
    keepDrawings();
    paintBar();
    if (!followJournal()) return;
    const id = selected?.id;
    showDrawings();
    select(mine().find((o) => o.id === id) ?? null);
  }
  function showDrawings(): void {
    followJournal();
    select(null);
    cancel();
    chart.removeOverlay({ groupId: 'mine' });
    // Gesperrt, bis man sie antippt: So verschiebt man beim Wischen den Chart und nicht aus Versehen eine Zeichnung.
    for (const d of store[key] ?? []) chart.createOverlay({ ...events, name: d.tool, id: d.id, groupId: 'mine', lock: true, points: d.points.map((p) => ({ timestamp: p.t, value: p.v })), extendData: { color: d.color, text: d.text, wide: !!d.wide }, styles: styleOf(d.color), ...below(d.tool) } as OverlayCreate);
    hideTwin();
  }
  /* Beim Zeichnen liegt eine eigene Fläche über den Kerzen, damit kein Tipp bei einer vorhandenen Zeichnung landet.
     Finger: Ein Kreuz lässt sich von überall aus schieben, ein Tipp setzt den Punkt dort. Der Finger verdeckt ihn also nie.
     Maus: Punkte einzeln anklicken oder die Linie in einem Zug ziehen. Der Stift folgt immer direkt. */
  const PANE = { paneId: 'candle_pane' };
  const create = (id: string, tool: Tool, points: object[], more = {}) => chart.createOverlay({ ...events, name: tool, id, groupId: 'mine', lock: true, points, extendData: { color: 0, text: '', wide: false }, styles: styleOf(0), ...below(tool), ...more } as OverlayCreate);
  const toSpot = ({ timestamp, value }: Point) => chart.convertToPixel({ timestamp, value }, PANE) as Spot;
  function toPoint({ x, y }: Spot, exact = false): Point {
    const [{ timestamp, value }] = chart.convertFromPixel([{ x, y }], PANE) as [Point];
    return { timestamp: exact ? Math.round(timestamp + ((x - toSpot({ timestamp, value }).x) / chart.getBarSpace().bar) * FRAMES[settings.frame] * 60_000) : timestamp, value };
  }
  /** Rastet an der Kerze unter dem Kreuz ein oder an einem Hoch oder Tief daneben. Bei Long und Short nur an der Kerze selbst, damit ein Stop auch knapp neben ein Tief passt. */
  function snap({ x, y }: Spot): { spot: Spot; point: Point; hit: boolean } {
    const [{ dataIndex, timestamp, value }] = chart.convertFromPixel([{ x, y }], PANE) as [Point & { dataIndex: number }], free = { spot: { x, y }, point: { timestamp, value }, hit: false };
    if (!settings.magnet) return free;
    const { from, to } = chart.getYAxes(PANE)[0]!.getRange(), { height } = chart.getSize('candle_pane', 'main')!, toY = (v: number) => (1 - (v - from) / (to - from)) * height; // ohne Runden, sonst stimmt der Preis nicht genau
    const first = (chart.convertToPixel({ dataIndex: 0 }, PANE) as Spot).x, step = chart.getBarSpace().bar, toX = (i: number) => first + i * step;
    const weak = isPosition(drawing?.tool ?? selected?.name ?? ''), best = pull({ x, y }, dataIndex, bars, toX, toY, weak ? 0 : matchMedia('(pointer: coarse)').matches ? 24 : 12);
    return best ? { spot: { x: weak ? x : toX(best.index), y: toY(best.price) }, point: { timestamp: bars[best.index]!.timestamp, value: best.price }, hit: true } : free;
  }
  /** Greift den nächsten Ziehpunkt der ausgewählten Zeichnung, auch wenn der Finger etwas daneben liegt. */
  function grab(at: Spot): Spot | null {
    pulled = null;
    if (!selected || selected.name === 'brush') return null;
    const near = selected.points.map((p) => toSpot(p as Point)).map((p, index) => ({ p, index, d: Math.hypot(p.x - at.x, p.y - at.y) })).sort((a, b) => a.d - b.d)[0];
    if (!near || near.d > 30) return null;
    pulled = { index: near.index, price: null };
    return near.p;
  }
  /** Der Baukasten rechnet beim Ziehen über ganze Bildpunkte. Eingerastet zählt der genaue Preis der Kerze. */
  function settle(o: Overlay<Extra>): void {
    const points = o.points.map(({ timestamp, value }) => ({ timestamp, value })), at = pulled;
    pulled = null;
    if (!at || at.price === null || !points[at.index]) return;
    points[at.index]!.value = at.price;
    const v = points.map((p) => p.value!) as [number, number, number];
    if (!isPosition(o.name) || sidesOk(o.name, ...v)) chart.overrideOverlay({ id: o.id, points });
  }
  /** Zeigt die Zeichnung schon vor dem Setzen. aim: wo das Kreuz gerade steht. */
  function preview(points: Point[], aim?: { point: Point; hit: boolean }): void {
    chart.removeOverlay({ groupId: 'draft' });
    if (!drawing) return;
    const { tool } = drawing, all = aim ? [...points, aim.point] : points, group = { groupId: 'draft' };
    if (isPosition(tool)) { if (all[0]) create('draft', tool, place(all[0], tool), group); }
    else if (all.length > 1 || (all.length && TOOLS[tool].points === 1)) create('draft', tool, all, group);
    if (tool === 'brush') return;
    const dot = ({ timestamp, value }: Point, kind: Dot) => chart.createOverlay({ name: 'dot', ...group, lock: true, points: [{ timestamp, value }], extendData: kind });
    points.forEach((p) => dot(p, 'set'));
    if (aim) dot(aim.point, aim.hit ? 'hit' : 'aim');
  }
  /** Beim Zielen stehen die Werte der Kerze nicht im Bild, den Preis zeigt die Achse. */
  const legendWhile = (aiming: boolean) => chart.setStyles({ candle: { tooltip: { showRule: aiming ? 'none' : 'follow_cross' } } });
  function cancel(): void {
    if (drawing?.aim) legendWhile(false);
    drawing = null;
    touch.aim(null);
    preview([]);
    paintBar();
  }
  function start(tool: Tool): void {
    sheet.close();
    select(null);
    cancel();
    if (!bars.length) return;
    drawing = { tool, points: [], aim: tool !== 'brush' && matchMedia('(pointer: coarse)').matches };
    paintBar();
    if (drawing.aim) aim(tool);
  }
  /** Kreuz für den Finger. Es beginnt in der Mitte, bei Long und Short am aktuellen Kurs. */
  function aim(tool: Tool): void {
    const main = chart.getSize('candle_pane', 'main')!, now = toSpot({ timestamp: bars.at(-1)!.timestamp, value: bars.at(-1)!.close }), middle = { x: main.width / 2, y: main.height / 2 };
    const seen = now.x > 0 && now.x < main.width && now.y > 0 && now.y < main.height;
    drawing!.at = snap(middle);
    legendWhile(true);
    touch.aim({
      start: isPosition(tool) && seen ? now : middle,
      move: (raw) => { const at = drawing!.at = snap(raw); preview(drawing!.points, at); return at.spot; },
      set: () => {
        const { points, at } = drawing!, last = points.at(-1);
        if (last && !far(toSpot(last), at!.spot)) { if (tool === 'path' && points.length > 1) finish(); return; } // noch nicht weitergeschoben. Beim Pfad heißt der zweite Tipp: fertig
        points.push(at!.point);
        if (full(tool, points.length)) { finish(); return; }
        preview(points, at);
        paintBar();
      },
    });
  }
  const full = (tool: Tool, n: number) => n >= Math.min(TOOLS[tool].points, MAX_PATH);
  function finish(): void {
    const { tool, points } = drawing!, id = crypto.randomUUID();
    cancel();
    create(id, tool, isPosition(tool) ? place(points[0]!, tool) : points);
    saveDrawings();
    select(mine().find((o) => o.id === id) ?? null);
  }
  const mask = $('#chart-mask');
  let down: Spot | null = null;
  const spot = (e: PointerEvent): Spot => { const b = mask.getBoundingClientRect(); return { x: Math.min(Math.max(e.clientX - b.left, 0), b.width), y: Math.min(Math.max(e.clientY - b.top, 0), b.height) }; };
  const far = (a: Spot, b: Spot) => Math.hypot(a.x - b.x, a.y - b.y) > 12;
  const skip = (e: PointerEvent) => !drawing || !e.isPrimary || (drawing.aim && e.pointerType === 'touch');
  const point = (p: Spot) => (drawing!.tool === 'brush' ? toPoint(p, true) : snap(p).point);
  mask.onpointerdown = (e) => {
    if (skip(e)) return;
    e.preventDefault();
    const last = drawing!.points.at(-1);
    if (drawing!.tool === 'path' && drawing!.points.length > 1 && !far(toSpot(last!), snap(spot(e)).spot)) { finish(); return; } // Doppelklick
    mask.setPointerCapture(e.pointerId);
    down = spot(e);
    drawing!.points.push(point(down));
    preview(drawing!.points);
    paintBar();
  };
  mask.onpointermove = (e) => {
    if (skip(e) || (!down && e.pointerType === 'touch')) return;
    const p = spot(e), { points, tool } = drawing!;
    if (tool === 'brush') { if (down && Math.hypot(p.x - down.x, p.y - down.y) > 3) { down = p; points.push(point(p)); preview(points); } return; }
    if (points.length && points.length < TOOLS[tool].points && (!down || far(down, p))) preview([...points, point(p)]);
  };
  mask.onpointerup = (e) => {
    if (skip(e) || !down) return;
    const p = spot(e), { points, tool } = drawing!, moved = far(down, p), need = TOOLS[tool].points;
    down = null;
    if (tool === 'brush') { if (points.length > 1) finish(); else cancel(); return; }
    if (moved) { if (need === 1) points[0] = point(p); else if (points.length < need) points.push(point(p)); }
    if (full(tool, points.length)) finish(); else paintBar();
  };
  mask.onpointercancel = (e) => { if (skip(e)) return; down = null; cancel(); };
  /** Long/Short: ein Punkt für den Einstieg, Stop und Ziel stehen erst einmal sichtbar im Verhältnis 1 : 2 daneben. */
  function place(from: Point, side: Side): Point[] {
    const main = chart.getSize('candle_pane', 'main')!, dir = side === 'long' ? 1 : -1, at = toSpot(from);
    const wide = Math.max(92, chart.getBarSpace().bar * 1.5), left = Math.max(0, Math.min(at.x, main.width - wide - 6)), a = toPoint({ x: left, y: at.y }), b = toPoint({ x: left + wide, y: at.y + dir * Math.max(18, main.height / 12) });
    const entry = roundTick(from.value), gap = Math.max(roundTick(Math.abs(b.value - entry)), 10 ** -context.tick);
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
    const tool = o.name as Tool, input = (id: string, name: string) => `<label>${name}<div class="input"><input id="p-${id}" inputmode="decimal" autocomplete="off"></div></label>`;
    const also = !isPosition(tool) || trendOn() ? '' : testOn() ? '<button type="button" id="p-test" class="also">Als Test ins Journal</button>' : '<button type="button" id="p-check" class="also">Im Rechner prüfen</button>';
    panel.innerHTML = `<h2>${isPosition(tool) ? `<button type="button" id="p-more" class="drop">${TOOLS[tool].name}${more}</button>` : TOOLS[tool].name}${also}${round('p-bin', 'Löschen', SIGNS.bin)}${round('p-close', 'Schließen', SIGNS.close)}</h2>${isPosition(tool)
      ? `<div class="three-in">${input('entry', 'Einstieg')}${input('stop', 'Stop')}${input('target', 'Ziel')}</div><p id="p-text" role="status"></p><div class="actions"><button type="button" id="p-rule"></button><button type="button" id="p-log" class="button main"></button></div><div id="p-info" role="status"></div><p id="p-saved" role="status"></p>`
      : tool === 'fib' || tool === 'fibExtension' ? `<div class="actions${tool === 'fib' ? ' three' : ''}">${tool === 'fib' ? '<button type="button" id="p-turn">Umdrehen</button>' : ''}<button type="button" id="p-wide">Bis zum Rand</button><button type="button" id="p-fit">Ganz zeigen</button></div>`
      : `${tool === 'note' ? '<div class="input"><input id="p-note" maxlength="60" placeholder="Text" aria-label="Text"></div>' : ''}${tool === 'measure' ? '' : `<div class="colors" role="group" aria-label="Farbe">${PALETTE.slice(0, COLORS).map((_, i) => `<button type="button" data-color="${i}" aria-label="Farbe ${i + 1}"></button>`).join('')}</div>`}`}`;
    const p = <T extends HTMLElement = HTMLElement>(id: string) => panel.querySelector<T>(`#p-${id}`)!;
    p('close').onclick = () => select(null);
    p('bin').onclick = () => { select(null); chart.removeOverlay({ id: o.id }); saveDrawings(); };
    panel.classList.remove('compact');
    if (isPosition(tool)) {
      const fold = () => { panel.classList.toggle('compact', !settings.details); p('more').setAttribute('aria-expanded', String(settings.details)); };
      fold();
      p('more').onclick = () => { settings.details = !settings.details; keep(); fold(); paintPanel(); };
      for (const id of ['entry', 'stop', 'target']) {
        p<HTMLInputElement>(id).onchange = () => {
          const v = ['entry', 'stop', 'target'].map((i) => parseNumber(p<HTMLInputElement>(i).value)) as [number, number, number];
          if (v.includes(null as never) || !sidesOk(tool, ...v)) { p('text').innerHTML = `<b class="down">${tool === 'long' ? 'Bei Long liegt der Stop unter und das Ziel über dem Einstieg.' : 'Bei Short liegt der Stop über und das Ziel unter dem Einstieg.'}</b>`; return; }
          move(o, v);
        };
      }
      p('rule').onclick = () => { const t = ruleTarget(o); if (t) move(o, [prices(o)[0], prices(o)[1], t]); };
      p('log').onclick = () => logPractice(o);
      if (testOn()) p('test').onclick = () => {
        const now = Date.now(), [entry, stopAt, target] = prices(o), t = createTest({ side: tool, time: o.points[0]!.timestamp!, entry, stop: stopAt, target }, linesNow(get('linien', now).data, now), journal.tests, now, crypto.randomUUID());
        const bad = typeof t === 'string' ? t : journal.putTest(t) ? '' : journal.problem;
        p('saved').innerHTML = bad ? `<b class="warnt">${esc(bad)}</b>` : `Test im Journal gespeichert${(t as Retest).late ? ', als nachträglich markiert' : ''}. <button type="button" class="link">Ansehen</button>`;
        const see = p('saved').querySelector('button');
        if (see) see.onclick = () => { document.body.classList.remove('full'); go.tests(); };
      };
      else if (!trendOn()) p('check').onclick = () => { // der Rechner nimmt Kurse vom Spotmarkt
        const [entry, stopAt, target] = prices(o);
        document.body.classList.remove('full');
        go.check({ coin: settings.coin, side: tool, entry, stop: stopAt, target });
      };
    } else {
      panel.querySelectorAll<HTMLElement>('[data-color]').forEach((b, i) => {
        b.style.color = PALETTE[i]!;
        b.onclick = () => { chart.overrideOverlay({ id: o.id, extendData: { ...o.extendData, color: i }, styles: styleOf(i) }); saveDrawings(); paintPanel(); };
      });
      const turn = panel.querySelector<HTMLElement>('#p-turn'), wide = panel.querySelector<HTMLElement>('#p-wide');
      if (turn) turn.onclick = () => { chart.overrideOverlay({ id: o.id, points: [...o.points].reverse().map(({ timestamp, value }) => ({ timestamp, value })) }); saveDrawings(); };
      if (wide) wide.onclick = () => { chart.overrideOverlay({ id: o.id, extendData: { ...o.extendData, wide: !o.extendData.wide } }); saveDrawings(); paintPanel(); };
      const fit = panel.querySelector<HTMLElement>('#p-fit');
      if (fit) fit.onclick = () => {
        const [a, b, c] = o.points.map((x) => x.value!) as [number, number, number?], all = c === undefined ? retracement(a, b) : extension(a, b, c);
        touch.fit((from, to) => include(all.map((l) => l.price), from, to));
        paintAuto();
      };
      const text = panel.querySelector<HTMLInputElement>('#p-note');
      if (text) {
        text.value = o.extendData.text;
        text.oninput = () => chart.overrideOverlay({ id: o.id, extendData: { ...o.extendData, text: text.value.trim() } });
        text.onchange = () => saveDrawings();
      }
    }
    paintPanel();
  }
  // ---- Übung ins Journal ----
  const TRADED = { spot: 'ohne Hebel', margin: 'mit Margin', futures: 'K-Perp' };
  /** Beginn an der linken Kante, wenn der Trade dort schon gewesen sein kann. */
  const pastOf = (o: Overlay<Extra>) => pastStart(bars, FRAMES[settings.frame], Math.min(...o.points.map((p) => p.timestamp!)), prices(o)[0], Date.now());
  function practiceOf(o: Overlay<Extra>, since?: number) {
    const [entry, stopAt, target] = prices(o), side = o.name as Side, coin = settings.coin, t = chartTrade(coin, cur(), side, futuresOn());
    return practice({ coin, currency: cur(), side, entry, stop: stopAt, target, ...t, ...savedAccount(coin, cur(), t.mode) }, journal.trades, Date.now(), since);
  }
  const breakText = (p: Practice) => (p.crvBad || p.breaks.length ? `<p class="warnt">Zählt als Regelbruch. ${p.breaks.map(esc).join(' ')}</p>` : '');
  /** since: Beginn von damals, null: ab jetzt, fehlt: noch nicht gefragt. */
  function logPractice(o: Overlay<Extra>, since?: number | null): void {
    const info = panel.querySelector<HTMLElement>('#p-info')!, p = practiceOf(o, since ?? undefined), now = Date.now();
    if (p.known) { document.body.classList.remove('full'); go.journal(); return; }
    const at = since === undefined ? pastOf(o) : null;
    if (at !== null) { // Werkzeug beginnt links von jetzt, und der Kurs war seitdem am Einstieg: geplant oder schon vorbei?
      const then = practiceOf(o, at);
      if (then.twin) { document.body.classList.remove('full'); go.trade(then.twin.id); return; }
      const from = clock(at, now), why = (x: Practice) => (x.breaks.length ? breakText(x) : '');
      info.innerHTML = `<div id="p-past"><p>Seit ${from} war der Kurs schon am Einstieg. Gab es den Trade da schon?${p.crvBad && (settings.details || p.breaks.length) ? ' <span class="warnt">1 : 2 passt nicht, das zählt als Regelbruch.</span>' : ''}</p><div><div><button type="button" class="button main">Ja, ab ${from} eintragen</button>${why(then)}</div><div><button type="button">Nein, erst ab jetzt</button>${why(p)}</div></div></div>`;
      info.dataset.of = JSON.stringify([at, prices(o)]);
      const [yes, no] = info.querySelectorAll('button');
      yes!.onclick = () => { info.innerHTML = ''; logPractice(o, at); };
      no!.onclick = () => { info.innerHTML = ''; logPractice(o, null); };
      return;
    }
    if (p.needsAccount) {
      const c = cur();
      info.innerHTML = `${breakText(p)}<label>Dein Kontostand in ${c === 'usd' ? '$' : '€'}, für die Größe der Übung. Er bleibt auf diesem Gerät.<div class="input"><input id="p-account" inputmode="decimal" autocomplete="off" placeholder="z. B. 1000"></div></label><button type="button" id="p-account-ok">Speichern und eintragen</button>`;
      const field = info.querySelector<HTMLInputElement>('#p-account')!;
      info.querySelector<HTMLElement>('#p-account-ok')!.onclick = () => {
        const n = parseNumber(field.value);
        if (!n || c !== cur()) { field.focus(); return; }
        go.account(c, field.value.trim());
        info.innerHTML = '';
        logPractice(o, since);
      };
      field.focus();
      return;
    }
    const id = crypto.randomUUID();
    if (p.trade && !journal.put({ ...p.trade, id, createdAt: now, updatedAt: now })) { info.innerHTML = `<p class="warnt">${esc(journal.problem)}</p>`; return; }
    if (p.trade?.since) { document.body.classList.remove('full'); go.trade(id); return; } // das Journal prüft sofort und zeigt das Ergebnis
    paintPanel();
  }
  /** short: schmales Feld, der Regelbruch wegen 1 : 2 steht dann schon in der Zeile darüber */
  function paintPractice(p: Practice, short: boolean, o: Overlay<Extra>): void {
    const log = panel.querySelector<HTMLButtonElement>('#p-log')!, info = panel.querySelector<HTMLElement>('#p-info')!, at = p.known ? null : pastOf(o), twin = at === null ? null : practiceOf(o, at).twin, end = twin && resultOf(twin);
    for (const el of panel.querySelectorAll<HTMLInputElement>('.three-in input')) el.disabled = p.known;
    log.textContent = p.known || twin ? 'Im Journal ansehen' : 'Als Übung ins Journal';
    log.disabled = !p.known && !!p.problem;
    if (info.querySelector('#p-account')) return; // gerade wird der Kontostand eingetippt
    if (info.querySelector('#p-past') && info.dataset.of === JSON.stringify([at, prices(o)])) return; // die Frage steht, solange die Zeichnung gleich bleibt
    info.innerHTML = twin ? `<p>Nachträglich eingetragen${end ? `: <b class="${end.r < 0 ? 'down' : 'up'}">${inR(end.r)}</b> nach Gebühren` : ''}.</p>` : p.known && short ? '<p>Als Übung eingetragen, die Zeichnung ist jetzt fest.</p>' : p.known ? '<p>Als Übung eingetragen. Solange sie offen ist, bleibt die Zeichnung fest. Zum Ändern die Übung im Journal löschen.</p>' : p.problem ? `<p class="warnt">${esc(p.problem)}</p>` : short && !p.breaks.length ? '' : breakText(p);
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
    const tool = o.name as Tool, fixed = held(tool, prices(o));
    if (o.lock !== fixed || o.needDefaultPointFigure === fixed) chart.overrideOverlay({ id: o.id, lock: fixed, needDefaultPointFigure: !fixed }); // fest: ohne Griffe
    if (!isPosition(tool)) { press('[data-color]', (b) => Number(b.dataset.color) === o.extendData.color); press('#p-wide', () => !!o.extendData.wide); return; }
    const v = prices(o), money = moneyIn(cur()), { mode, fees } = chartTrade(settings.coin, cur(), tool, futuresOn()), q = position(tool, ...v, fees), t = ruleTarget(o);
    ['entry', 'stop', 'target'].forEach((id, i) => { const el = panel.querySelector<HTMLInputElement>(`#p-${id}`)!; if (el !== document.activeElement || !panel.contains(document.activeElement)) el.value = dec(v[i]!, context.tick); });
    const p = practiceOf(o), short = !settings.details;
    panel.querySelector('#p-text')!.innerHTML = q && short
      ? `Nach Gebühren <b class="${q.ok ? 'up' : 'down'}">${ratio(q.net)}</b>${q.ok ? ', Regel 1 : 2 erfüllt.' : `, unter 1 : 2.${p.known || p.problem || p.breaks.length ? '' : ' Regelbruch.'}`}`
      : q ? `Stop ${plus(q.stopPct)}, Ziel ${plus(q.targetPct)}. CRV ${ratio(q.crv)}, nach Gebühren <b class="${q.ok ? 'up' : 'down'}">${ratio(q.net)}</b> (${TRADED[mode]}). ${q.ok ? 'Regel 1 : 2 erfüllt.' : 'Regel 1 : 2 nicht erfüllt.'}${mode === 'margin' && tool === 'short' ? ' Short geht nur mit Margin.' : ''}`
      : 'Die Gebühren im Rechner fehlen oder sind ungültig.';
    const rule = panel.querySelector<HTMLButtonElement>('#p-rule')!;
    rule.disabled = fixed || !t || t === v[2];
    rule.textContent = t ? `1 : 2 bei ${money(t, context.tick)}` : '1 : 2 nicht möglich';
    paintPractice(p, short, o);
  }

  // ---- Anzeige rundherum ----
  const bar = $('#chart-bar'), grip = $('#bar-grip'), now = $('#chart-now');
  const floating = openBar(bar, grip, () => settings.bar, (p) => { const resized = p.small !== settings.bar.small; settings.bar = p; keep(); if (resized) paintBar(); }, (top, done) => {
    // Der Knopf zum neuesten Kurs weicht der Leiste aus, Schilder am unteren Rand auch
    const box = bar.parentElement!.offsetHeight, end = top + bar.offsetHeight, usual = box - 34 - 44, wide = bar.offsetWidth > 100;
    now.style.top = `${top < usual + 50 && end > usual - 6 ? (top >= 60 ? top - 50 : end + 6) : usual}px`;
    const floor = wide && box - end < 60 ? top - 4 : Infinity;
    if (done && floor !== context.floor) { context.floor = floor; chart.resize(); }
  });
  function paintBar(): void {
    const small = settings.bar.small && !drawing;
    bar.classList.toggle('small', small);
    bar.classList.toggle('drawing', !!drawing);
    grip.innerHTML = svg(small ? SIGNS.pen : SIGNS.grip);
    grip.setAttribute('aria-label', small ? 'Werkzeuge zeigen. Ziehen verschiebt den Knopf' : 'Leiste verschieben. Antippen macht sie klein');
    grip.setAttribute('aria-expanded', String(!small));
    $('.favs').innerHTML = settings.favorites.map((t) => `<button type="button" class="round" data-tool="${t}" aria-label="${TOOLS[t].name}" aria-pressed="${drawing?.tool === t}">${svg(ICONS[t])}</button>`).join('') || '<p>Noch keine Favoriten</p>';
    $<HTMLButtonElement>('#chart-undo').disabled = !undo[key]?.length;
    hint.hidden = mask.hidden = !drawing;
    floating.paint();
    if (!drawing) return;
    const main = chart.getSize('candle_pane', 'main')!, need = TOOLS[drawing.tool].points, n = drawing.points.length;
    Object.assign(mask.style, { left: `${main.left}px`, top: `${main.top}px`, width: `${main.width}px`, height: `${main.height}px` });
    const { tool, aim } = drawing, which = need === Infinity ? `Punkt ${n + 1}` : `${POINTS[tool]?.[n] ?? 'Punkt'} ${n + 1}/${need}`;
    hint.querySelector('span')!.textContent = need === 0 ? 'Mit dem Finger zeichnen' : aim ? tool === 'path' && n > 1 ? which : need > 1 ? `${which}: schieben, tippen` : 'Kreuz schieben, tippen' : isPosition(tool) ? 'Einstieg antippen' : need === 1 ? 'Stelle antippen' : `${which} antippen`;
    $('#hint-magnet').hidden = !need;
    $('#hint-back').hidden = !need || !n;
    $('#hint-done').hidden = tool !== 'path' || n < 2;
    press('#hint-magnet', () => settings.magnet);
  }
  let drawnNews = '';
  /** Große Termine, nur auf Zeiteinheiten bis 1 Stunde: Auf gröberen Kerzen stünde an fast jeder etwas. Bei Linien und Trendfolge ist der Platz unten belegt. */
  function drawNews(): void {
    const now = Date.now(), minutes = FRAMES[settings.frame], last = bars.at(-1), marks = last && !settings.hidden && !viewOn() && minutes <= 60 ? chartMarks(get('calendar', now).data, bars[0]!.timestamp, now) : [];
    const drawing: NewsDrawing = { marks, step: minutes * 60_000 }, next = marks.length ? JSON.stringify([drawing, bars[0]!.timestamp]) : '';
    if (next === drawnNews) return;
    drawnNews = next;
    chart.removeOverlay({ groupId: 'news' });
    if (next) chart.createOverlay({ name: 'news', groupId: 'news', lock: true, zLevel: -1, points: [{ timestamp: last!.timestamp, value: last!.close }], extendData: drawing });
  }
  function paintInfo(): void {
    drawNews();
    paintMarkets();
    const last = bars.at(-1), now = Date.now(), el = $('#chart-state');
    $('#chart-price').textContent = last ? moneyIn(cur())(last.close, context.tick) : DASH;
    $('#chart-pair').textContent = futuresOn() ? COINS[settings.coin].future : `${COINS[settings.coin].symbol}/${cur().toUpperCase()}`;
    const bad = state.failed && !state.live;
    el.className = state.live ? 'live' : bad ? 'bad' : '';
    const from = futuresOn() ? 'Kraken Futures' : 'Kraken';
    el.textContent = state.live ? `Live, ${from}` : bad ? (state.time ? `Veraltet, Stand ${clock(state.time, now)}` : `${from} nicht erreichbar`) : state.time ? `${from}, ${age(state.time, now)}` : 'Lädt …';
  }

  // ---- Handelszeiten der Aktienbörsen ----
  function paintMarkets(): void {
    const now = Date.now(), el = $('#chart-markets'), room = chart.getSize('candle_pane', 'main')?.width;
    if (!room || !canvas.clientWidth) return;
    const all = MARKETS.map((m) => { const s = status(m, now); return { m, s, ...shortText(s, now) }; });
    const html = (tight: boolean) => all.map(({ m, s, text, soon }) => `<span class="${s?.open ? 'open' : soon ? 'soon' : ''}"><i></i>${room < 450 ? m.short : m.name} ${tight ? text.replace('ab ', '') : text}</span>`).join('');
    const key = `${room} ${html(false)}`;
    if (el.dataset.key === key) return;
    el.dataset.key = key;
    el.innerHTML = html(false);
    if (el.offsetWidth > room) el.innerHTML = html(true); // sonst läge das Ende auf der Preisachse
    el.setAttribute('aria-label', `Handelszeiten: ${all.map(({ m, s, text }) => `${m.name} ${s ? `${s.open ? 'offen' : 'geschlossen, öffnet'} ${text}` : 'unbekannt'}`).join(', ')}`);
  }
  function marketSheet(): void {
    const now = Date.now();
    sheet.innerHTML = `<h2>Handelszeiten${round('sheet-close', 'Schließen', SIGNS.close)}</h2><div class="markets">${MARKETS.map((m) => {
      const s = status(m, now), next = nextSpecial(m, now);
      return `<div class="market ${s?.open ? 'open' : ''}"><h3><i></i>${m.name}</h3><p>${longText(s, now).replace(/(\d) /g, '$1&nbsp;')}</p>${s ? `<p class="fine">Handel ${hoursOn(m, s.at)} Uhr${next ? `<br>${next}` : ''}</p>` : ''}</div>`;
    }).join('')}</div><p class="fine">Regulärer Handel an den Aktienbörsen, in deutscher Uhrzeit. Kryptowährungen werden immer gehandelt. Quellen: ${MARKETS.map((m) => `<a href="${m.source}" target="_blank" rel="noopener noreferrer">Börse ${m.name}</a>`).join(', ')}, Stand ${CHECKED}.</p>`;
    sheet.onchange = null;
    sheet.onclick = (e) => { if (e.target === sheet || (e.target as Element).closest('#sheet-close')) sheet.close(); };
  }

  // ---- Laden ----
  function load(): void {
    stop?.();
    if (review && ((review.coin ?? 'btc') !== settings.coin || (review.currency ?? 'eur') !== cur())) endReview();
    if (review && (linesOn() || trendDay())) { viewBefore = settings.view; settings.view = 'aus'; } // dort stehen andere Kerzen
    const coin = COINS[settings.coin], was = special, mode = `${viewOn()} ${trendDay()}`, view = viewOn(), on = futuresOn(), fits = linesOn() || trendDay();
    special = fits;
    key = spotKey();
    bars = [];
    placed = false;
    state = { live: false, failed: false, time: null };
    Object.assign(context, { fine: [], minutes: FRAMES[settings.frame], tick: on ? coin.perpDigits : coin.tick, sign: cur() === 'usd' ? '$' : '€' });
    press('[data-chart-coin]', (b) => b.dataset.chartCoin === settings.coin);
    press('[data-frame]', (b) => b.dataset.frame === settings.frame);
    press('[data-chart-money]', (b) => b.dataset.chartMoney === cur());
    pick.querySelector('span')!.textContent = `${coin.symbol} ${settings.frame}`;
    pick.setAttribute('aria-label', `${coin.symbol} ${settings.frame}, Coin, Zeiteinheit und Währung wählen`);
    chart.setSymbol({ ticker: on ? coin.future : coin.symbol, pricePrecision: on ? coin.perpDigits : coin.tick, volumePrecision: 2 });
    chart.setPeriod(PERIODS[settings.frame]);
    touch.reset();
    touch.auto();
    paintChoice();
    $('#lines-card').hidden = $('#lines-jump').hidden = !view;
    const foot = footOn();
    $('#foot-card').hidden = $('#foot-jump').hidden = !foot;
    root.classList.toggle('with-foot', foot);
    root.classList.toggle('with-lines', view);
    $('#chart-marks').hidden = $('#chart-days').hidden = view; // Linien und Trendfolge stehen für sich, ohne Indikatoren
    if (fits !== was) {
      if (!fits) chart.setBarSpace(space); else keepSpace();
      chart.setOffsetRightDistance(48);
    }
    if (mode !== wasMode) { applyIndicators(); wasMode = mode; }
    paintAuto();
    fitted = false;
    chart.removeOverlay({ groupId: 'levels' });
    chart.removeOverlay({ groupId: 'gaps' });
    chart.removeOverlay({ groupId: 'trend' });
    drawnLevels = drawnGaps = drawnTrend = '';
    context.edge = { top: 0, bottom: 0 };
    onAxis = null;
    showDrawings();
    drawReview();
    listen();
  }
  /** Holt fehlende Kerzen und hört dann live zu. Die Ansicht bleibt, wie sie ist. */
  function listen(): void {
    stop?.();
    stopFoot?.();
    stopFoot = footOn() ? openFootprint($('#foot-card'), cur(), futuresOn(), (n) => { footStep = n; }) : null;
    readFees();
    paintInfo();
    const daily = () => { void refresh(); futures = openFutures(updateTrend, COINS[settings.coin].future, '1d'); updateTrend(); }, end = () => { futures?.close(); futures = null; };
    if (futuresOn() && trendDay()) { stop = end; daily(); return; }
    if (futuresOn()) { futures = openFutures(updateLines); stop = () => { futures?.close(); futures = null; }; updateLines(); return; }
    const feed = openFeed({
      coin: settings.coin, currency: cur(), minutes: FRAMES[settings.frame], last: () => bars.at(-1)?.timestamp,
      onAll: (list) => { bars = list; placed = false; chart.resetData(); chart.scrollToRealTime(); fixes = 0; applyDays(true); feedProfile(); updateLines(); updateTrend(); drawReview(); aimReview(); },
      onNew: (list) => { for (const c of list) { if (c.timestamp === bars.at(-1)?.timestamp) bars[bars.length - 1] = c; else bars.push(c); push?.(c); } paintInfo(); updateLines(); updateTrend(); },
      onState: (s) => { state = s; paintInfo(); feedProfile(); if (placed && shownDay !== midnight(Date.now())) applyDays(true); }, // kommt alle 2 Sekunden
    });
    stop = () => { feed(); end(); };
    if (viewOn()) { void refresh(); updateLines(); updateTrend(); }
  }

  // ---- 1 Tag, 2 Tage, Vortag ----
  let daysWidth = 0, daysBar = 0, fixes = 0; // zuletzt eingestellte Breite des Charts und der Kerzen · wie oft nachgestellt
  let placed = false, shownDay = 0; // Der Vortag steht im Bild · „heute“ dazu
  const paintDays = () => press('[data-days]', (b) => b.dataset.days === String(settings.days));
  /** Merkt die Kerzenbreite ohne Zeitraum. */
  function keepSpace(): void {
    const { bar } = chart.getBarSpace();
    if (!settings.days && bar !== daysBar) space = bar;
  }
  /** So viel Zeit füllt genau die Breite. Die Wahl gilt, bis man selbst zoomt oder eine Zeiteinheit nimmt, mit der es nicht geht. */
  function applyDays(fresh = false): void {
    const width = chart.getSize('candle_pane', 'main')?.width ?? 0, days = settings.days;
    if (!days || viewOn() || review || width < 60) return;
    const yes = days === 'vortag' ? dayBefore(bars, Date.now()) : null;
    if (daysFrame(settings.frame, days, width) !== settings.frame || (days === 'vortag' && !yes)) { endDays(); chart.setBarSpace(space); return; }
    const { bar, gap } = daysView(settings.frame, days, width), back = !now.hidden; // back: man schaut gerade weiter zurück
    daysWidth = width;
    chart.setBarSpace(daysBar = yes ? Math.min(50, width / (yes[1] - yes[0] + 1)) : bar);
    if (yes && fresh) {
      placed = false;
      chart.scrollToDataIndex(yes[1]);
      placed = true;
      shownDay = midnight(Date.now());
      now.hidden = yes[1] >= bars.length - 1; // auch wenn nur eine Kerze danach kommt
    } else if (!yes && !back) { chart.setOffsetRightDistance(gap); chart.scrollToRealTime(); }
  }
  /** Beim Vortag: Hat man ihn aus dem Bild gewischt? Ein paar Bildpunkte zählen nicht. */
  function leftDay(): boolean {
    const yes = dayBefore(bars, Date.now()), width = chart.getSize('candle_pane', 'main')?.width ?? 0, x = yes && (chart.convertToPixel({ dataIndex: yes[1], value: 0 }, { paneId: 'candle_pane' }) as { x?: number }).x;
    return typeof x !== 'number' || Math.abs(x + daysBar / 2 - width) > Math.max(12, daysBar);
  }
  function endDays(): void {
    settings.days = 0;
    placed = false;
    keep();
    paintDays();
  }
  /** Wieder wie vorher, beim neuesten Kurs. */
  function leaveDays(): void {
    endDays();
    chart.setBarSpace(space);
    chart.setOffsetRightDistance(48);
    chart.scrollToRealTime();
  }
  root.querySelectorAll<HTMLElement>('[data-days]').forEach((b) => { b.onclick = () => {
    const days = b.dataset.days === 'vortag' ? 'vortag' : Number(b.dataset.days) as Days, width = chart.getSize('candle_pane', 'main')?.width ?? 0;
    touch.auto();
    paintAuto();
    if (settings.days === days && (now.hidden || days === 'vortag')) { leaveDays(); return; } // „1 Tag“ weiter hinten im Chart: erst wieder nach vorn
    keepSpace();
    settings.days = days;
    placed = false;
    const frame = daysFrame(settings.frame, days, width), other = frame !== settings.frame;
    settings.frame = frame;
    keep();
    paintDays();
    if (other) { load(); return; }
    chart.scrollToRealTime();
    now.hidden = true;
    applyDays(true);
  }; });
  paintDays();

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
    if (!linesOn()) return;
    const now = Date.now(), from = yesterday(now), v = get(linesFile(), now), file = v.data;
    if (euro()) {
      if (!fitted && bars.length) fitted = fit(bars.filter((c) => c.timestamp >= from).length);
      return drawLines(now, []);
    }
    if (!futures) return;
    const next = file ? merge(file.bars, futures.bars(), now) : [];
    show(next, fit);
    const last = next.at(-1), live = futures.live() && last?.timestamp === Math.floor(now / 900_000) * 900_000;
    state = { live, failed: !live && (!!futures.time() || v.failed || !!file), time: last ? Math.min(last.timestamp + 900_000, futures.time() !== null && last.timestamp + 900_000 > now ? futures.time()! : Infinity) : null };
    paintInfo();
    drawLines(now, file ? gaps(next, now) : []);
  }
  function drawLines(now: number, all: Gap[]): void {
    const l = linesNow(get(linesFile(), now).data, now), from = yesterday(now);
    const levels: Level[] = l ? [{ name: 'VAH', price: l.vah, color: '#a26bff', place: 'above' }, { name: 'VAL', price: l.val, color: '#a26bff', place: 'below' }, { name: 'POC', price: l.poc, color: '#ff9500', place: 'on' }] : [];
    const first = bars.find((c) => c.timestamp >= from)?.timestamp ?? 0, levelKey = JSON.stringify([levels, first]), gapKey = JSON.stringify([all, bars.length]);
    if (levelKey !== drawnLevels) {
      drawnLevels = levelKey;
      chart.removeOverlay({ groupId: 'levels' });
      if (first) for (const x of levels) chart.createOverlay({ name: 'level', groupId: 'levels', lock: true, points: [{ timestamp: first, value: x.price }], extendData: x });
    }
    if (gapKey !== drawnGaps) {
      drawnGaps = gapKey;
      chart.removeOverlay({ groupId: 'gaps' });
      for (const [i, g] of all.entries()) if (!g.end) chart.createOverlay({ name: 'gap', groupId: 'gaps', lock: true, points: [{ timestamp: g.to, value: bars.find((c) => c.timestamp === g.to)!.low }], extendData: { count: g.count, row: i % 3 } });
    }
    paintLines(all);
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
  function paintLines(missing: Gap[]): void {
    const now = Date.now(), v = get(linesFile(), now), file = v.data, l = linesNow(file, now), day = utcDay(yesterday(now)), stopped = stoppedSince(file, now), money = moneyIn(cur());
    const loading = !file && !v.failed;
    $('#lines-short').innerHTML = l ? `${day.slice(0, 6)} <span>${formName(l.form)}</span>` : loading ? 'lädt …' : 'keine aktuellen Daten';
    $('#lines-short').className = l || loading ? '' : 'bad';
    const why = !file ? 'Die Datei ist gerade nicht erreichbar. Die App versucht es weiter.' : file.day === yesterday(now) && file.missing ? `Für den ${day} fehlen bei Kraken ${file.missing} Minuten. Ohne vollständigen Tag gibt es keine Linien.`
      : `Die Linien vom ${day} sind noch nicht berechnet. Das passiert automatisch nach 0 Uhr UTC, oft mit Verspätung.`;
    const html = `<h2>Linien vom ${day}</h2>${l
      ? `<div class="row"><span><i class="line poc"></i>POC</span><b>${money(l.poc, 0)}</b></div><div class="row"><span><i class="line"></i>VAH</span><b>${money(l.vah, 0)}</b></div><div class="row"><span><i class="line"></i>VAL</span><b>${money(l.val, 0)}</b></div>
        <p><b>${formName(l.form)}.</b> ${reason(l)}</p>`
      : loading ? '<p>Wird geladen …</p>' : `<p><b>Keine aktuellen Daten.</b> ${why}</p>`}
      ${stopped ? stoppedHtml(stopped, now) : ''}
      ${missing.length ? `<p class="warnt">Es fehlen Kerzen: ${missing.map((g) => span(g.from, g.to)).join('; ')}. Sie kommen mit einer der nächsten Aktualisierungen.</p>` : ''}
      <p class="fine">${euro() ? 'Gerechnet aus allen Trades von BTC/EUR am Spotmarkt. Die Linien in Dollar kommen vom Futures-Markt und können woanders liegen.' : 'Das Volumenprofil ist eine Näherung aus 1-Minuten-Kerzen.'} Ein Tag geht von 0 bis 24 Uhr UTC. Indikatoren sind in dieser Ansicht aus.${file ? `<br>Quelle: Kraken ${euro() ? 'Spotmarkt (BTC/EUR)' : `Futures (${PRODUCT})`}, ${clock(file.checked, now)}, ${age(file.checked, now)}` : ''}</p>`;
    const card = $('#lines-card');
    if (card.dataset.html !== html) { card.innerHTML = html; card.dataset.html = html; }
  }

  // ---- Trendfolge ----
  let onAxis: TrendDrawing | null = null;
  /** Nahe Marken der Trendfolge kommen mit ins Bild, ferne stehen mit Pfeil am Rand. */
  const axis: YAxisOverride = { paneId: 'candle_pane', createRange: ({ defaultRange: d }) => {
    if (!bars.length) return d;
    let a = d.from, b = d.to;
    if (onAxis && trendOn()) {
      const { from, to } = seen(chart, onAxis.step);
      const groups = onAxis.marks.flatMap((m): [number, number][] => {
        const v = m.steps.filter(([t], i, all) => t < to && (all[i + 1]?.[0] ?? Infinity) > from).map((x) => x[1]);
        return v.length ? [[Math.min(...v), Math.max(...v)]] : [];
      });
      [a, b] = widen(a, b, groups);
    }
    const trade = reviewRange();
    if (trade) [a, b] = around(a, b, trade, chart.getSize('candle_pane', 'main')?.height ?? 200);
    // Ohne Fenster unter den Kerzen liegt die Leiste sonst auf ihnen
    const high = chart.getSize('candle_pane', 'main')?.height ?? 0;
    if (context.floor < high && context.floor > high / 2) a = b - ((b - a) * high) / context.floor;
    if (a === d.from && b === d.to) return d;
    const range = b - a;
    return { from: a, to: b, range, realFrom: a, realTo: b, realRange: range, displayFrom: a, displayTo: b, displayRange: range };
  } };
  let wasMode = '', drawnTrend = '';

  // ---- Übung aus dem Journal ----
  let review: Trade | null = null, spaceBefore: number | null = null, viewBefore: View | null = null;
  /** true: Die gemerkte Anzeige ist wieder an, der Chart muss neu laden. */
  function endReview(): boolean {
    const back = viewBefore;
    review = viewBefore = null;
    if (back) { settings.view = back; keep(); }
    return !!back;
  }
  const real = () => review?.kind === 'echt'; // Uhrzeit nicht bekannt: nur Preise als Linien, solange der Trade offen ist
  const reaches = () => !!review && !!bars.length && (real() || bars[0]!.timestamp <= spanOf(review).from);
  /** Preise der gezeigten Übung, solange sie im Bild ist: Dann passen Stop und Ziel ganz hinein. */
  function reviewRange(): [number, number] | null {
    if (!review || !reaches()) return null;
    const { from, to } = seen(chart, FRAMES[settings.frame] * 60_000), span = spanOf(review), all = [review.entry, review.stop, review.target!, ...(review.exit ? [review.exit.price] : [])];
    return real() || (span.from <= to && (span.to ?? Infinity) >= from) ? [Math.min(...all), Math.max(...all)] : null;
  }
  /** Der Chart zeigt die Übung fest an, verschieben lässt sie sich hier nicht. */
  function drawReview(): void {
    chart.removeOverlay({ groupId: 'review' });
    if (!review && spaceBefore !== null) { if (settings.days) applyDays(true); else chart.setBarSpace(spaceBefore); spaceBefore = null; }
    const box = $('#review'), res = review && resultOf(review);
    box.hidden = $('#review-close').hidden = !review;
    root.classList.toggle('with-review', !!review); // der Trade steht dann statt der Anzeige in der Zeile
    hideTwin();
    if (!touch.manual()) chart.overrideYAxis(axis);
    if (!review) return;
    const name = `${review.side === 'long' ? 'Long' : 'Short'} ${day(review.date).slice(0, 6)}, ${res ? inR(res.r) : real() ? `${review.mode === 'futures' ? 'K\u2011Perp ' : ''}offen` : review.watch?.filled ? 'läuft' : 'wartet'}`;
    box.querySelector('span')!.textContent = bars.length && !reaches() ? `Für ${settings.frame} zu lange her` : name;
    if (!reaches()) return;
    const last = bars.at(-1)!.timestamp, { from, to, exact } = real() ? { from: last, to: null, exact: false } : spanOf(review);
    chart.createOverlay({ name: 'review', groupId: 'review', lock: true, points: [{ timestamp: from, value: review.entry }, { timestamp: Math.min(to ?? last, last), value: review.exit?.price ?? review.entry }], extendData: { stop: review.stop, target: review.target!, filled: !!review.watch?.filled, end: real() ? 'linien' : !review.exit ? 'offen' : exact ? 'genau' : 'ungefähr' } satisfies Reviewed });
  }
  /** Das Werkzeug, aus dem die Übung entstand, ruht so lange. Sonst lägen zwei Kästen übereinander. */
  function hideTwin(): void {
    const t = review && reaches() ? { ...review, exit: null } : null;
    for (const o of mine()) {
      if (!isPosition(o.name)) continue;
      const visible = !(t && toolTrade([t], settings.coin, cur(), o.name, o.points.map((p) => p.value!)));
      if (o.visible === visible) continue;
      if (!visible && selected?.id === o.id) select(null);
      chart.overrideOverlay({ id: o.id, visible });
    }
  }
  /** Schiebt die Übung in die Mitte des Bildes. */
  function aimReview(): void {
    const width = chart.getSize('candle_pane', 'main')?.width ?? 0;
    if (!review || real() || !reaches() || width < 60) return;
    const { from, to } = spanOf(review), at = (t: number) => { const i = bars.findIndex((c) => c.timestamp > t); return (i < 0 ? bars.length : i) - 1; }, first = at(from), last = to === null ? bars.length - 1 : at(to), count = last - first + 1;
    spaceBefore ??= chart.getBarSpace().bar;
    const bar = Math.max(2, Math.min(10, width / Math.max(40, count * 1.8))), end = last + Math.round((width / bar - count) / 2);
    chart.setBarSpace(bar);
    if (end < bars.length) chart.scrollToDataIndex(end); else chart.scrollToRealTime();
  }
  reviewed = (t) => {
    const { from, to } = spanOf(t);
    review = t;
    settings.coin = t.coin ?? 'btc';
    if (!real()) settings.frame = frameFor(from, to, Date.now());
    keep();
    if (cur() !== (t.currency ?? 'eur')) currency.set(t.currency ?? 'eur');
    key = ''; // beim Öffnen neu laden
  };
  wanted = (coin) => {
    if (coin === settings.coin && !review) return;
    endReview();
    settings.coin = coin;
    keep();
    key = '';
  };
  $('#review-close').onclick = () => { if (endReview()) load(); else drawReview(); };
  $('#review-back').onclick = () => { if (review) go.trade(review.id); };
  /** Alles neu aus Tageskerzen und laufender Kerze. Die Marken hängen nur an abgeschlossenen Tagen, nie am Zoom. */
  function updateTrend(): void {
    if (!trendOn()) return;
    const now = Date.now(), coin = settings.coin, src = euro() ? get(`${coin}1d`, now) : get('trend', now), day = Math.floor(now / 86_400_000) * 86_400_000;
    const data = src.data && ('coins' in src.data ? src.data.coins[coin] : src.data);
    const v = data ? trendView(data, now, euro() ? src.time! : undefined) : null, x = v?.levels;
    const own = futuresOn(), seenLive = own ? futures?.bars() ?? [] : bars, live = trendDay() ? seenLive.find((c) => c.timestamp === day) ?? null : null;
    if (own) show(data ? dayCandles(data, seenLive, now) : [], () => fit(58));
    else if (trendDay() && !fitted && bars.length) fitted = fit(58);
    const last = bars.at(-1), on = !!futures?.live() && !!live;
    if (own) state = { live: on, failed: !on && (!!futures?.time() || src.failed || !!data), time: last ? (live && futures ? futures.time() : last.timestamp + 86_400_000) : null };
    paintInfo();

    const marks: TrendMark[] = x ? [{ name: 'EMA200', color: '#a26bff', steps: x.ema200 }, { name: '20-Tage-Hoch', color: '#2f8fff', steps: x.high20 }, { name: '20-Tage-Tief', color: '#2f8fff', steps: x.low20, below: true }] : [];
    const drawing: TrendDrawing = { marks, step: FRAMES[settings.frame] * 60_000, digits: euro() ? COINS[coin].tick : COINS[coin].perpDigits, running: live ? { t: day, text: `${dayOf(day / 1000)} noch nicht geschlossen` } : null, last: last?.close ?? null };
    const missing = own && v && live ? Math.max(0, bars.findIndex((c) => c.timestamp === day) - 1) : 0, gap = missing ? (day - bars[missing]!.timestamp) / 86_400_000 - 1 : 0;
    const nextKey = JSON.stringify([{ ...drawing, marks: marks.map((m) => m.steps.at(-1)) }, gap, bars[0]?.timestamp]);
    if (nextKey !== drawnTrend) {
      drawnTrend = nextKey;
      onAxis = drawing;
      if (!chart.overrideOverlay({ id: 'trend', extendData: drawing }) && last) chart.createOverlay({ name: 'trend', id: 'trend', groupId: 'trend', lock: true, points: [{ timestamp: bars[0]!.timestamp, value: bars[0]!.close }], extendData: drawing });
      chart.removeOverlay({ groupId: 'gaps' });
      if (gap && live) chart.createOverlay({ name: 'gap', groupId: 'gaps', lock: true, points: [{ timestamp: day, value: live.low }], extendData: { count: gap, row: 1 } });
      if (!touch.manual()) chart.overrideYAxis(axis); // Preisachse neu, die Marken können sich geändert haben. Von Hand gedehnt bleibt sie so.
    }
    const loading = !data && !src.failed, short = trendShort(v, loading), html = trendCard(v, coin, loading, src.time, now, own || euro() ? null : `${COINS[coin].symbol}/USD`, cur()), card = $('#lines-card');
    $('#lines-short').textContent = short.text;
    $('#lines-short').className = short.bad ? 'bad' : '';
    if (card.dataset.html === html) return;
    card.innerHTML = html;
    card.dataset.html = html;
  }

  // ---- Auswahl ----
  const choice = $('#lines-switch'), menu = $('#view-menu');
  function paintChoice(): void {
    const on = viewOn(), v = VIEWS[settings.view];
    choice.querySelector('span')!.innerHTML = settings.view === 'aus' ? 'Anzeige' : v.name.replace(/ .*/, '<i>$&</i>'); // auf schmalen Handys steht nur das erste Wort, das Datum daneben
    choice.classList.toggle('on', on);
    const card = $('#lines-card'), short = $('#lines-short');
    card.innerHTML = card.dataset.html = '';
    short.className = '';
    short.textContent = on || !v.frame ? '' : viewFits(settings.view, settings.coin) ? `nur ${v.frame}` : 'nur BTC, 15m'; // gemerkt, passt aber gerade nicht
    short.hidden = settings.view === 'aus';
  }
  /** Aufklappen unter einem Knopf. Ein Tipp daneben oder Escape schließt wieder. */
  function dropdown(button: HTMLElement, list: HTMLElement, focus: string, fill = () => {}): (back?: boolean) => void {
    const close = (back = false) => {
      if (list.hidden) return;
      list.hidden = true;
      button.setAttribute('aria-expanded', 'false');
      if (back) button.focus({ preventScroll: true });
    };
    button.onclick = () => {
      if (!list.hidden) return close();
      fill();
      list.hidden = false;
      button.setAttribute('aria-expanded', 'true');
      list.querySelector<HTMLElement>(focus)?.focus({ preventScroll: true });
    };
    list.addEventListener('keydown', (e) => { if (e.key === 'Escape') close(true); });
    document.addEventListener('pointerdown', (e) => { if (!list.contains(e.target as Node) && !button.contains(e.target as Node)) close(); });
    return close;
  }
  const closePick = dropdown(pick, $('#pick-menu'), '[data-frame][aria-pressed=true]');
  const closeMenu = dropdown(choice, menu, '[aria-checked=true]:not(:disabled),button:not(:disabled)', () => {
    menu.innerHTML = (Object.keys(VIEWS) as View[]).map((id) => `<button type="button" role="menuitemradio" data-view="${id}" aria-checked="${settings.view === id}" ${viewFits(id, settings.coin) ? '' : 'disabled'}><i aria-hidden="true"></i><span>${VIEWS[id].name}<small>${VIEWS[id].small}</small></span></button>`).join('');
  });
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
    if (e.key === 'Tab') closeMenu();
    else if (step) { e.preventDefault(); all.at((all.indexOf(document.activeElement as HTMLElement) + step) % all.length)!.focus(); }
  };

  function readFees(): void {
    const both = { long: chartTrade(settings.coin, cur(), 'long', futuresOn()).fees, short: chartTrade(settings.coin, cur(), 'short', futuresOn()).fees };
    context.fees = (side) => both[side];
  }

  // ---- Blätter ----
  const pressed = (on: boolean) => `aria-pressed="${on}"`;
  function indicatorSheet(): void {
    const below = settings.indicators.filter((i) => INDICATORS[i].below).length;
    const chips = (kind: 'ema' | 'sma') => `<div class="chips">${AVERAGES.map((n) => `<button type="button" data-${kind}="${n}" ${pressed(settings[kind].includes(n))}>${n}</button>`).join('')}</div>`;
    sheet.innerHTML = `<h2>Indikatoren${round('sheet-close', 'Schließen', SIGNS.close)}</h2>
      <h3>EMA</h3>${chips('ema')}<h3>SMA, gestrichelt</h3>${chips('sma')}<h3>Weitere</h3>
      ${(Object.entries(INDICATORS) as [IndicatorId, (typeof INDICATORS)[IndicatorId]][]).map(([id, x]) => `<label class="check"><input type="checkbox" data-ind="${id}" ${settings.indicators.includes(id) ? 'checked' : ''} ${x.below && below >= MAX_BELOW && !settings.indicators.includes(id) ? 'disabled' : ''}><span>${x.name} <small>${id === 'VP' ? 'im sichtbaren Bereich' : x.params.join(', ')}</small></span></label>`).join('')}
      <p class="fine">Unter dem Chart ist Platz für ${MAX_BELOW} Indikatoren.</p>
      <p class="fine">Volumen-Profil: Je länger der Balken, desto mehr wurde zu diesem Preis gehandelt. Gezählt wird, was gerade zu sehen ist. Geschätzt aus den Kerzen von Kraken, weiter zurück gröber.</p>`;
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
    const rest = GROUPS.map((g) => ({ ...g, tools: g.tools.filter((t) => !settings.favorites.includes(t)) })).filter((g) => g.tools.length), n = (store[key] ?? []).length;
    sheet.innerHTML = `<h2>Werkzeuge${round('sheet-close', 'Schließen', SIGNS.close)}</h2>
      <h3>Meine Favoriten</h3>${settings.favorites.map(row).join('') || '<p>Tippe auf einen Stern. Favoriten liegen direkt unter dem Chart.</p>'}
      ${rest.map((g) => `<h3>${g.name}</h3>${g.tools.map(row).join('')}`).join('')}
      <h3>Zielen</h3><label class="check"><input type="checkbox" id="sheet-magnet" ${settings.magnet ? 'checked' : ''}><span>Magnet <small>rastet an Hochs und Tiefs ein</small></span></label>
      <button type="button" class="button main danger" id="sheet-clear" ${n ? '' : 'disabled'}>Alle Zeichnungen löschen (${esc(COINS[settings.coin].name)}: ${n})</button>`;
    sheet.onchange = (e) => { const box = e.target as HTMLInputElement; if (box.id === 'sheet-magnet') { settings.magnet = box.checked; keep(); } };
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

  const jump = (to: string, block: 'start' | 'end') => () => $(to).scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block });
  $('#foot-jump').onclick = jump('#foot-card', 'end');
  $('#lines-jump').onclick = jump('#lines-card', 'start');
  $('#foot-help').onclick = () => openSheet(() => {
    sheet.innerHTML = `<h2>Footprint lesen${round('sheet-close', 'Schließen', SIGNS.close)}</h2>${footprintHelp(footStep, cur(), futuresOn())}`;
    sheet.onchange = null;
    sheet.onclick = (e) => { if (e.target === sheet || (e.target as Element).closest('#sheet-close')) sheet.close(); };
  });
  $('#chart-indicators').onclick = () => openSheet(indicatorSheet);
  $('#chart-tools').onclick = () => openSheet(toolSheet);
  $('#chart-markets').onclick = () => openSheet(marketSheet);
  $('#chart-eye').onclick = () => { settings.hidden = !settings.hidden; keep(); applyIndicators(); };
  $('#chart-full').onclick = () => { press('#chart-full', () => document.body.classList.toggle('full')); };
  now.onclick = () => { if (settings.days === 'vortag' && !review) leaveDays(); else chart.scrollToRealTime(200); };
  $('#chart-auto').onclick = () => { touch.auto(); paintAuto(); };
  document.addEventListener('pointerup', () => { if (open) setTimeout(paintAuto); }); // nach touchend, dort fällt die Entscheidung
  $('#chart-undo').onclick = () => {
    const now = store[key] ?? [], stay = now.filter((d) => held(d.tool, d.points.map((p) => p.v)));
    for (let last = undo[key]?.pop(); last !== undefined; last = undo[key]?.pop()) {
      const old = JSON.parse(last) as Drawing[], next = [...old.map((d) => stay.find((x) => x.id === d.id) ?? d), ...stay.filter((x) => !old.some((d) => d.id === x.id))];
      if (JSON.stringify(next) === JSON.stringify(now)) continue; // hätte nur ein festes Werkzeug geändert
      store[key] = next;
      keepDrawings();
      return showDrawings();
    }
    paintBar();
  };
  $('#hint-stop').onclick = cancel;
  $('#hint-done').onclick = finish;
  $('#hint-back').onclick = () => { if (!drawing) return; drawing.points.pop(); preview(drawing.points, drawing.at); paintBar(); };
  $('#hint-magnet').onclick = () => { settings.magnet = !settings.magnet; keep(); touch.again(); paintBar(); };
  $('.favs').onclick = (e) => {
    const t = (e.target as Element).closest<HTMLElement>('[data-tool]')?.dataset.tool as Tool | undefined;
    if (t) { if (drawing?.tool === t) cancel(); else start(t); }
  };
  root.querySelectorAll<HTMLElement>('[data-chart-coin]').forEach((b) => { b.onclick = () => { settings.coin = b.dataset.chartCoin as Coin; keep(); closePick(true); load(); }; });
  root.querySelectorAll<HTMLElement>('[data-chart-money]').forEach((b) => { b.onclick = () => { closePick(true); currency.set(b.dataset.chartMoney as Currency); }; });
  root.querySelectorAll<HTMLElement>('[data-frame]').forEach((b) => { b.onclick = () => { settings.frame = b.dataset.frame as Frame; keep(); closePick(true); load(); }; });
  chart.subscribeAction('onVisibleRangeChange', () => {
    now.hidden = !bars.length || chart.getVisibleRange().to >= bars.length;
    feedProfile();
  });
  chart.subscribeAction('onZoom', () => { if (settings.days && !viewOn() && !review) endDays(); });
  chart.subscribeAction('onScroll', () => { if (placed && leftDay() && !viewOn() && !review) endDays(); });

  // Fast ohne Breite (anderer Tab, kurz beim Umbauen der Seite) verliert der Chart seine rechte Kante, deshalb dann nichts tun. Der Baukasten misst auch von sich aus nach.
  const tiny = () => !canvas.clientHeight || canvas.clientWidth < 100, resize = chart.resize.bind(chart);
  chart.resize = () => { if (!tiny()) resize(); };
  new ResizeObserver(() => {
    if (tiny()) return;
    chart.resize();
    fitPanes();
    // Neben den Kerzen bleibt höchstens gut die Hälfte leer, auch nach kräftigem Wischen
    const empty = Math.round(canvas.clientWidth * 0.5);
    chart.setMaxOffsetLeftDistance(empty);
    chart.setMaxOffsetRightDistance(empty);
    fixes = 0;
  }).observe(canvas);
  // Auch die Preisachse wird mal breiter, mal schmaler. Der Zeitraum soll trotzdem genau passen, höchstens ein paar Mal, damit nichts flackert.
  new ResizeObserver(() => { if (chart.getSize('candle_pane', 'main')?.width !== daysWidth && fixes++ < 5) applyDays(); }).observe(chart.getDom('candle_pane', 'main')!);
  new MutationObserver(() => { paintTheme(); applyIndicators(); }).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
  onChange(() => { if (open && key !== spotKey()) load(); else if (open) { updateLines(); updateTrend(); drawNews(); } });
  needTrend(() => open && trendOn() && !euro());
  needCandles(() => open && trendOn() && euro() && `${settings.coin}1d`);
  paintTheme();
  applyIndicators();

  shown = (next) => {
    if (next === open) return;
    open = next;
    if (open) {
      if (review) review = journal.trades.find((t) => t.id === review!.id && !(real() && t.exit)) ?? null; // inzwischen beendet oder gelöscht
      const back = !review && endReview();
      if (back || key !== spotKey() || !bars.length) { load(); return; }
      drawReview();
      if (followJournal() || JSON.stringify(current()) !== JSON.stringify(store[key] ?? [])) showDrawings();
      else paintPanel(); // die Übung kann inzwischen beendet oder gelöscht sein
      listen();
      return;
    }
    stop?.();
    stop = null;
    stopFoot?.();
    stopFoot = null;
    closeMenu();
    closePick();
    if (root.hidden) { sheet.close(); select(null); cancel(); document.body.classList.remove('full'); press('#chart-full', () => false); }
  };
}
