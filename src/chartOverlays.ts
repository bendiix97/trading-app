// Eigene Zeichenwerkzeuge und Indikatoren für den Chart-Baukasten KLineChart.
import { getFigureClass, registerFigure, registerIndicator, registerOverlay, utils, type Chart, type KLineData, type OverlayFigure, type OverlayTemplate, type YAxis } from 'klinecharts';
import type { Fees, Side } from './calc';
import type { Mark } from './calendar';
import { atrLine, macd, netText, position, stochastic, type Candle } from './chartTools';
import { profile, slices, stepFor } from './profile';
import { extension, levelText, retracement, roomy, type Priced } from './fib';
import { dec } from './format';
import { valueAt, type Steps } from './trendChart';

/** Vom Chart gesetzt: Nachkommastellen, Geldzeichen und Gebühren des gewählten Coins. */
export const context = { tick: 1, sign: '€', fees: (_: Side): Fees => ({ entry: null, stop: null, target: null, open: null }), up: '#3fe3a4', down: '#ff9498', text: '#fff', dim: '#999', fine: [] as Candle[], minutes: 60, back: '#000', accent: '#8fd8ff', edge: { top: 0, bottom: 0 }, floor: Infinity }; // edge: Platz für die Schilder der Trendfolge am Rand, floor: Oberkante der Werkzeugleiste, wenn sie unten liegt
const WIDEST = 0.4; // So breit wird der längste Balken im Volumen-Profil, als Anteil am Chart
export const roundTick = (v: number) => Number(v.toFixed(context.tick));
export const plus = (n: number) => `${n < 0 ? '−' : '+'}${dec(Math.abs(n))} %`;
export interface Extra { color: number; text: string; wide?: boolean }

const label = (x: number, y: number, text: string, color: string, more = {}, look = {}): OverlayFigure => ({
  type: 'text', ignoreEvent: true, attrs: { x, y, text, align: 'left', baseline: 'middle', ...more },
  styles: { style: 'fill', color: context.back, backgroundColor: color, size: 12, weight: 600, borderSize: 0, borderRadius: 4, paddingLeft: 5, paddingRight: 5, paddingTop: 3, paddingBottom: 3, ...look },
});
const rect = (x: number, y: number, x2: number, y2: number, color: string, alpha: string): OverlayFigure => ({
  type: 'rect', attrs: { x: Math.min(x, x2), y: Math.min(y, y2), width: Math.abs(x2 - x), height: Math.abs(y2 - y) }, styles: { style: 'stroke_fill', color: color + alpha, borderColor: color, borderSize: 1 },
});

/** Kerzen, deren Mitte im Bild ist. getVisibleRange nennt links auch solche, die schon aus dem Bild sind. */
export function inView(chart: Chart): Candle[] {
  const { from, to } = chart.getVisibleRange(), width = chart.getSize('candle_pane', 'main')?.width ?? 0;
  return (chart.getDataList() as Candle[]).slice(from, to).filter((_, i) => { const { x = -1 } = chart.convertToPixel({ dataIndex: from + i }, { paneId: 'candle_pane' }) as { x?: number }; return x >= 0 && x <= width; });
}
export const MARKET_LINE = 16; // Zeile mit den Marktzeiten ganz oben im Chart
/** So viel Platz brauchen oben links die Marktzeiten, die Werte der Durchschnitte und die der Kerze unter dem Fadenkreuz. Das Kreuz kennt nur der innere Speicher des Baukastens. */
function legendHeight(chart: Chart): number {
  const values = chart.getIndicators({ paneId: 'candle_pane' }).reduce((n, i) => n + i.figures.length, 0), narrow = (chart.getSize('candle_pane', 'main')?.width ?? 0) < 290;
  const cross = chart.getStyles().candle.tooltip.showRule === 'follow_cross' && !!(chart as unknown as { getChartStore(): { getCrosshair(): { paneId?: string } } }).getChartStore().getCrosshair().paneId;
  return MARKET_LINE + Math.ceil(values / 3) * 20 + (cross ? (narrow ? 50 : 34) : 0);
}
const positionTool = (side: Side): OverlayTemplate => ({
  name: side, totalStep: 2, needDefaultPointFigure: true, needDefaultYAxisFigure: true,
  createPointFigures: ({ chart, coordinates: [a, s, z], overlay: { points }, bounding }) => {
    if (!a || !s || !z) return [];
    const [entry, stop, target] = points.map((p) => roundTick(p.value!)) as [number, number, number];
    const p = position(side, entry, stop, target, context.fees(side));
    const x = Math.min(a.x, s.x), right = Math.max(a.x, s.x), dir = target > entry ? 1 : -1;
    const out = [rect(x, a.y, right, z.y, context.up, '1f'), rect(x, a.y, right, s.y, context.down, '1f'), { type: 'line', attrs: { coordinates: [{ x, y: a.y }, { x: right, y: a.y }] }, styles: { color: context.text, size: 1.5 } }];
    if (!p || right < 0 || x > bounding.width) return out;
    // Kleine Schrift außerhalb der Box, damit die Kerzen frei bleiben. Die Preise stehen im Feld nach dem Antippen.
    const top = Math.max(legendHeight(chart), context.edge.top), low = Math.min(bounding.height - context.edge.bottom, context.floor);
    const rows = (y: number, way: number, texts: [text: string, color: string][]) => {
      const high = texts.length * 15, free = y + way * (high + 4), step = free < top || free > low ? -way : way; // kein Platz mehr: innen
      const first = Math.min(Math.max(y + step * 11, top + (step < 0 ? high - 5 : 10)), low - (step < 0 ? 10 : high - 5));
      return texts.map(([text, color], i) => {
        const half = text.length * 3 + 5, middle = Math.max(half, Math.min((x + right) / 2, bounding.width - half));
        return label(middle, first + step * 15 * i, text, color, { align: 'center' }, { color, backgroundColor: `${context.back}99`, size: 11, paddingLeft: 3, paddingRight: 3, paddingTop: 1, paddingBottom: 1 });
      });
    };
    // Ob 1 : 2 nach Gebühren passt, zeigen Häkchen oder Kreuz und die Farbe
    return [...out, ...rows(z.y, -dir, [[`Ziel ${plus(p.targetPct)}`, context.up], [netText(p), p.ok ? context.up : context.down]]), ...rows(s.y, dir, [[`Stop ${plus(p.stopPct)}`, context.down]])];
  },
  // Stop und Ziel bleiben auf ihrer Seite und enden an derselben Stelle.
  performEventPressedMove: ({ points, performPointIndex: i }) => {
    const [e, s, z] = points;
    if (!e || !s || !z) return;
    if (i === 1) Object.assign(z, { timestamp: s.timestamp, dataIndex: s.dataIndex });
    if (i === 2) Object.assign(s, { timestamp: z.timestamp, dataIndex: z.dataIndex });
    const step = 10 ** -context.tick, long = side === 'long', low = long ? s : z, high = long ? z : s;
    if (i === 0) e.value = Math.min(Math.max(e.value!, low.value! + step), high.value! - step);
    else if (points[i] === low) low.value = Math.max(step, Math.min(low.value!, e.value! - step));
    else high.value = Math.max(high.value!, e.value! + step);
    for (const p of points) p.value = roundTick(p.value!);
  },
});

type Spot = { x: number; y: number };
const colorOf = (o: { styles?: unknown }) => (o.styles as { line?: { color?: string } } | undefined)?.line?.color ?? context.text;
const dashed = (coordinates: Spot[]): OverlayFigure => ({ type: 'line', attrs: { coordinates }, styles: { style: 'dashed', dashedValue: [5, 4], size: 1.5, color: '#868b98' } });
/** Linie durch alle Punkte mit einer Spitze am letzten. */
function arrow(points: Spot[], color: string): OverlayFigure[] {
  const end = points.at(-1)!, from = [...points].reverse().find((p) => Math.hypot(p.x - end.x, p.y - end.y) > 1);
  const line: OverlayFigure = { type: 'line', attrs: { coordinates: points }, styles: { color, size: 2 } };
  if (!from) return [line];
  const way = Math.atan2(end.y - from.y, end.x - from.x), wing = (turn: number) => ({ x: end.x - 13 * Math.cos(way + turn), y: end.y - 13 * Math.sin(way + turn) });
  return [line, { type: 'line', ignoreEvent: true, attrs: { coordinates: [wing(0.5), end, wing(-0.5)] }, styles: { color, size: 2.5 } }];
}
/** Rechtes Ende der Stufen: so breit wie die Bewegung oder auf Wunsch bis zum Rand. */
const reachOf = (extra: Extra | undefined, x: number, wide: number, width: number) => (extra?.wide ? Math.max(width, x + 1) : x + Math.max(wide, 40));
/** Fibonacci-Stufen als Farbflächen. Die Flächen lassen sich antippen, aber nicht ziehen: Sonst verschiebt Wischen die Zeichnung statt den Chart. */
function bands(levels: Priced[], x: number, right: number, toY: (price: number) => number, bounding: { width: number; height: number }, way: Spot[]): OverlayFigure[] {
  if (right < 0 || x > bounding.width) return [dashed(way)];
  const rows = levels.map((l) => ({ ...l, y: toY(l.price) })), flat = (y: number) => [{ x, y }, { x: right, y }];
  const fills = rows.slice(1).map((l, i): OverlayFigure => ({ type: 'rect', ignoreEvent: ['onPressedMoveStart'], attrs: { x, y: Math.min(l.y, rows[i]!.y), width: right - x, height: Math.abs(l.y - rows[i]!.y) }, styles: { style: 'fill', color: `${l.fill}2e` } }));
  const lines = rows.map((l): OverlayFigure => ({ type: 'line', attrs: { coordinates: flat(l.y) }, styles: { color: l.color, size: 1.5 } }));
  const free = roomy(rows.filter((l) => l.y > 8 && l.y < bounding.height - 8), 15), texts = rows.filter((l) => free.includes(l.r)).map((l) => ({ ...l, text: levelText(l.r, l.price, context.tick) }));
  // Links neben der Fläche, sonst rechts daneben, sonst innen über der Linie
  const wide = Math.max(0, ...texts.map((t) => t.text.length)) * 6.6 + 8, side = x >= wide ? 'left' : right + wide <= bounding.width ? 'right' : 'in';
  const spot = { left: { x: x - 3, align: 'right' }, right: { x: right + 3 }, in: { x: Math.max(x, 0) + 3, baseline: 'bottom' } }[side];
  const names = texts.map((l) => label(0, l.y - (side === 'in' ? 2 : 0), l.text, l.color, spot, { color: l.color, backgroundColor: `${context.back}a6`, paddingLeft: 3, paddingRight: 3, paddingTop: 1, paddingBottom: 1 }));
  return [...fills, dashed(way), ...lines, ...names];
}

const custom: OverlayTemplate[] = [
  positionTool('long'), positionTool('short'),
  {
    name: 'fib', totalStep: 3, needDefaultPointFigure: true, needDefaultYAxisFigure: true,
    createPointFigures: ({ coordinates: [a, b], overlay, bounding, yAxis }) => {
      if (!a || !b) return [];
      const x = Math.min(a.x, b.x), levels = retracement(overlay.points[0]!.value!, overlay.points[1]!.value!);
      return bands(levels, x, reachOf(overlay.extendData as Extra, x, Math.abs(b.x - a.x), bounding.width), (v) => yAxis!.convertToPixel(v), bounding, [a, b]);
    },
  },
  {
    // Drei Punkte: Anfang und Ende der Bewegung, dann die Stelle, ab der sie noch einmal läuft
    name: 'fibExtension', totalStep: 4, needDefaultPointFigure: true, needDefaultYAxisFigure: true,
    createPointFigures: ({ coordinates: [a, b, c], overlay, bounding, yAxis }) => {
      if (!a || !b) return [];
      if (!c) return [dashed([a, b])];
      const [from, to, start] = overlay.points.map((p) => p.value!) as [number, number, number];
      return bands(extension(from, to, start), c.x, reachOf(overlay.extendData as Extra, c.x, Math.abs(b.x - a.x), bounding.width), (v) => yAxis!.convertToPixel(v), bounding, [a, b, c]);
    },
  },
  { name: 'arrow', totalStep: 3, needDefaultPointFigure: true, createPointFigures: ({ coordinates: [a, b], overlay }) => (a && b ? arrow([a, b], colorOf(overlay)) : []) },
  { name: 'path', totalStep: 3, needDefaultPointFigure: true, createPointFigures: ({ coordinates, overlay }) => (coordinates.length > 1 ? arrow(coordinates, colorOf(overlay)) : []) },
  {
    name: 'circle', totalStep: 3, needDefaultPointFigure: true,
    createPointFigures: ({ coordinates: [a, b], overlay }) => {
      if (!a || !b) return [];
      const [x, y, rx, ry] = [(a.x + b.x) / 2, (a.y + b.y) / 2, Math.abs(b.x - a.x) / 2, Math.abs(b.y - a.y) / 2], color = colorOf(overlay);
      const coordinates = Array.from({ length: 48 }, (_, i) => ({ x: x + rx * Math.cos((i * Math.PI) / 24), y: y + ry * Math.sin((i * Math.PI) / 24) }));
      return { type: 'polygon', attrs: { coordinates }, styles: { style: 'stroke_fill', color: `${color}26`, borderColor: color, borderSize: 1.5 } };
    },
  },
  { name: 'box', totalStep: 3, needDefaultPointFigure: true, createPointFigures: ({ coordinates: [a, b], overlay }) => (a && b ? rect(a.x, a.y, b.x, b.y, overlay.styles?.line?.color ?? context.text, '26') : []) },
  {
    name: 'measure', totalStep: 3, needDefaultPointFigure: true,
    createPointFigures: ({ chart, coordinates: [a, b], overlay: { points } }) => {
      if (!a || !b) return [];
      const from = roundTick(points[0]!.value!), diff = roundTick(points[1]!.value!) - from, color = diff < 0 ? context.down : context.up;
      const n = Math.round(Math.abs(b.x - a.x) / chart.getBarSpace().bar);
      return [rect(a.x, a.y, b.x, b.y, color, '26'), label((a.x + b.x) / 2, b.y + (b.y > a.y ? 14 : -14), `${diff < 0 ? '−' : '+'}${dec(Math.abs(diff), context.tick)} ${context.sign}  ${plus((diff / from) * 100)}  ${n} ${n === 1 ? 'Kerze' : 'Kerzen'}`, color, { align: 'center' })];
    },
  },
  {
    name: 'note', totalStep: 2, needDefaultPointFigure: true,
    createPointFigures: ({ coordinates: [a], overlay }) => (a ? { type: 'text', attrs: { x: a.x + 8, y: a.y, text: (overlay.extendData as Extra).text || 'Text', baseline: 'middle' }, styles: { color: context.back, backgroundColor: overlay.styles?.line?.color, borderSize: 0, borderRadius: 5, size: 14, paddingLeft: 6, paddingRight: 6, paddingTop: 4, paddingBottom: 4 } } : []),
  },
];

/** Punkte beim Zeichnen: gesetzte Punkte voll, das Ziel als Ring. Eingerastet an einer Kerze ist der Ring gefüllt. */
export type Dot = 'set' | 'aim' | 'hit';
custom.push({
  name: 'dot', totalStep: 2,
  createPointFigures: ({ coordinates: [p], overlay }) => {
    if (!p) return [];
    const kind = overlay.extendData as Dot, circle = (r: number, styles: object): OverlayFigure => ({ type: 'circle', ignoreEvent: true, attrs: { x: p.x, y: p.y, r }, styles });
    const full = circle(kind === 'set' ? 6 : 4, { style: 'fill', color: context.accent });
    return kind === 'set' ? [full] : [circle(10, { style: 'stroke', borderColor: context.accent, borderSize: 2 }), ...(kind === 'hit' ? [full] : [])];
  },
});

/** Feste Linie mit Preis über die ganze Breite. Nicht antippbar, damit Zeichnen und Wischen wie gewohnt gehen. */
export interface Level { name: string; price: number; color: string; place: 'above' | 'on' | 'below' }
custom.push({
  name: 'level', totalStep: 1,
  createPointFigures: ({ coordinates: [a], overlay, bounding }) => {
    if (!a) return [];
    const l = overlay.extendData as Level, dy = l.place === 'above' ? -11 : l.place === 'below' ? 11 : 0;
    return [
      { type: 'line', ignoreEvent: true, attrs: { coordinates: [{ x: 0, y: a.y }, { x: bounding.width, y: a.y }] }, styles: { color: l.color, size: 2 } },
      { ...label(l.place === 'on' ? 104 : 4, a.y < 0 ? a.y + dy : Math.max(MARKET_LINE + 10, a.y + dy), `${l.name} ${dec(l.price, 0)}`, l.color) },
    ];
  },
}, {
  // Lücke: Die Kerzen davor und danach stehen nebeneinander, die Linie dazwischen sagt, was fehlt.
  name: 'gap', totalStep: 1,
  createPointFigures: ({ chart, coordinates: [a], overlay, bounding }) => {
    if (!a) return [];
    const x = a.x - chart.getBarSpace().bar / 2, { count: n, row } = overlay.extendData as { count: number; row: number };
    if (x < 0 || x > bounding.width) return [];
    return [
      { type: 'line', ignoreEvent: true, attrs: { coordinates: [{ x, y: 0 }, { x, y: bounding.height }] }, styles: { style: 'dashed', color: context.text, size: 1, dashedValue: [4, 4] } },
      label(Math.min(Math.max(x, 52), bounding.width - 52), Math.min(bounding.height, context.floor) - 12 - 22 * row, n === 1 ? '1 Kerze fehlt' : `${n} Kerzen fehlen`, context.text, { align: 'center' }),
    ];
  },
});

/** Übung aus dem Journal, fest eingezeichnet: Punkte sind Einstieg und Ausstieg. end: genau, wenn die App das Ende in den Kerzen gefunden hat. */
export interface Reviewed { stop: number; target: number; filled: boolean; end: 'offen' | 'genau' | 'ungefähr' | 'linien' } // linien: echter Trade, nur Preise über die ganze Breite, die Uhrzeit kennt die App nicht
custom.push({
  name: 'review', totalStep: 2,
  createPointFigures: ({ chart, coordinates: [a, b], overlay, bounding, yAxis }) => {
    if (!a || !b) return [];
    const { stop, target, filled, end } = overlay.extendData as Reviewed, y = (v: number) => yAxis!.convertToPixel(v), wide = Math.max(6, chart.getBarSpace().bar);
    const whole = end === 'linien', x = whole ? 0 : a.x, right = whole ? bounding.width : end === 'offen' ? Math.max(b.x + 40, x + wide) : Math.max(b.x, x + wide), [goal, loss] = [y(target), y(stop)], up = goal < a.y;
    if (right < 0 || x > bounding.width) return [];
    const line = (from: { x: number; y: number }, to: { x: number; y: number }, more = {}): OverlayFigure => ({ type: 'line', ignoreEvent: true, attrs: { coordinates: [from, to] }, styles: { color: context.text, size: 1.5, ...more } });
    const dot = (at: { x: number; y: number }): OverlayFigure => ({ type: 'circle', ignoreEvent: true, attrs: { x: at.x, y: at.y, r: 5 }, styles: { style: 'stroke_fill', color: context.text, borderColor: context.back, borderSize: 2 } });
    const quiet = (f: OverlayFigure): OverlayFigure => ({ ...f, ignoreEvent: true }), place = (v: number, away: number) => Math.min(Math.max(v + away, legendHeight(chart) + 11), Math.min(bounding.height, context.floor) - 11);
    const mid = whole ? 34 : Math.max(30, Math.min((Math.max(x, 0) + Math.min(right, bounding.width)) / 2, bounding.width - 30)), name = (text: string, at: number, color: string, shift = 0) => label(mid + shift, at, text, color, { align: 'center' }, { color, backgroundColor: `${context.back}99` });
    const flat = (at: number, color: string, more = {}) => line({ x, y: at }, { x: right, y: at }, { color, ...more }), dashed = { style: 'dashed', dashedValue: [4, 3] };
    const out = whole ? [flat(goal, context.up, dashed), flat(loss, context.down, dashed), flat(a.y, context.text)] : [quiet(rect(x, a.y, right, goal, context.up, '1f')), quiet(rect(x, a.y, right, loss, context.down, '1f')), flat(a.y, context.text)];
    if (end === 'genau' || end === 'ungefähr') out.push(line({ x, y: a.y }, { x: b.x, y: b.y }, dashed));
    const away = (v: number) => (v < 0 ? ' ↑' : v > bounding.height ? ' ↓' : ''); // liegt außerhalb des Bildes
    out.push(name(`Ziel${away(goal)}`, place(goal, up ? -11 : 11), context.up), name(`Stop${away(loss)}`, place(loss, up ? 11 : -11), context.down));
    if (whole) out.push(name(`Einstieg${away(a.y)}`, place(a.y, up ? 11 : -11), context.text, 64)); // daneben, sonst verdeckt es bei kleinem Abstand den Stop
    if (filled) out.push(dot({ x, y: a.y }));
    if (end === 'genau') out.push(dot(b));
    return out;
  },
});

/** Genaue Stelle eines Zeitpunkts, auch mitten in einer Kerze oder nach der letzten. step: Länge einer Kerze in Millisekunden. */
function timeline(chart: Chart, step: number): (t: number) => number {
  // Beim Schieben läuft das hier für jedes Bild: eine Umrechnung für alle Zeitpunkte
  const bars = chart.getDataList(), space = chart.getBarSpace().bar, first = Math.max(0, chart.getVisibleRange().from), left = (chart.convertToPixel({ dataIndex: first }, { paneId: 'candle_pane' }) as { x: number }).x;
  return (t) => {
    let a = 0, b = bars.length - 1;
    while (a < b) { const m = (a + b + 1) >> 1; if (bars[m]!.timestamp <= t) a = m; else b = m - 1; }
    const part = (t - bars[a]!.timestamp) / step, inside = a < bars.length - 1 ? Math.min(part, 1) : part;
    return left + (a - first + inside - 0.5) * space;
  };
}

/** Große Termine: dünne senkrechte Linie, der Name ganz unten in einer Zeile. Liegen zwei zu eng, fehlt der ältere Name, bis man näher heranzoomt. */
export interface NewsDrawing { marks: Mark[]; step: number }
custom.push({
  name: 'news', totalStep: 1, needDefaultYAxisFigure: false,
  createPointFigures: ({ chart, overlay, bounding: { width, height } }) => {
    if (!chart.getDataList().length) return [];
    const { marks, step } = overlay.extendData as NewsDrawing, x = timeline(chart, step), top = legendHeight(chart) + 4, low = Math.min(height, context.floor);
    let free = width; // so weit reicht der Platz nach rechts
    return [...marks].sort((a, b) => b.at - a.at).flatMap(({ at, text }) => {
      const a = x(at), half = text.length * 3 + 4, middle = Math.max(half, Math.min(a, width - half)), fits = middle + half <= free;
      if (a < 0 || a > width) return [];
      const line: OverlayFigure = { type: 'line', ignoreEvent: true, attrs: { coordinates: [{ x: a, y: top }, { x: a, y: fits ? low - 18 : height }] }, styles: { style: 'dashed', dashedValue: [3, 4], size: 1, color: `${context.text}66` } };
      if (!fits) return [line];
      free = middle - half - 4;
      return [line, label(middle, low - 9, text, context.text, { align: 'center' }, { color: context.text, backgroundColor: `${context.back}99`, size: 11, weight: 500, paddingLeft: 3, paddingRight: 3, paddingTop: 1, paddingBottom: 1 })];
    });
  },
});

/** Marken der Trendfolge, alle als Treppe: Jeder Tag zeigt den Wert, der damals galt. */
export interface TrendMark { name: string; color: string; steps: Steps; below?: boolean }
export interface TrendDrawing { marks: TrendMark[]; step: number; digits: number; running: { t: number; text: string } | null; last: number | null }
const visible = (axis: YAxis) => { const { realFrom: a, realTo: b } = axis.getRange(); return (v: number) => v >= Math.min(a, b) && v <= Math.max(a, b); };
/** Welche Zeit gerade zu sehen ist. to: Unendlich, solange die neueste Kerze im Bild ist. */
export function seen(chart: Chart, step: number): { from: number; to: number } {
  const bars = chart.getDataList(), r = chart.getVisibleRange(), a = bars[Math.max(0, r.from)], b = bars[Math.min(r.to, bars.length) - 1];
  return { from: a?.timestamp ?? 0, to: r.to >= bars.length || !b ? Infinity : b.timestamp + step };
}
/** Marken mit dem Wert, der am rechten Bildrand galt. Beim Zurückschieben also die Werte von damals. */
export const marksAt = (d: TrendDrawing, to: number): (TrendMark & { price: number })[] => d.marks.flatMap((m) => { const price = valueAt(m.steps, to); return price === null ? [] : [{ ...m, price }]; });
// extendData nur aus einfachen Objekten: klinecharts kopiert es, eine Map wäre danach leer.
custom.push({
  name: 'trend', totalStep: 1, needDefaultYAxisFigure: false,
  createPointFigures: ({ chart, overlay, bounding, yAxis }) => {
    const drawing = overlay.extendData as TrendDrawing, { step, digits, running } = drawing, { from, to: edge } = seen(chart, step), past = edge !== Infinity, marks = marksAt(drawing, edge), space = chart.getBarSpace().bar, bars = chart.getDataList(), out: OverlayFigure[] = [], width = bounding.width;
    if (!bars.length) return out;
    const exact = timeline(chart, step), x = (t: number) => Math.max(-10, Math.min(width + 10, exact(t))); // so passt ein Tageswechsel auf jeder Zeiteinheit
    const y = (v: number) => yAxis!.convertToPixel(v), see = visible(yAxis!);
    const line = (coordinates: { x: number; y: number }[], color: string, more = {}): OverlayFigure => ({ type: 'line', ignoreEvent: true, attrs: { coordinates }, styles: { color, size: 2, ...more } });
    const stairs = (list: Steps, color: string) => {
      const points = list.flatMap(([t, v], i) => {
        const next = list[i + 1]?.[0];
        if (t > edge + step || (next !== undefined && next < from - step)) return [];
        const a = x(t), b = next === undefined ? width : x(next);
        return b < 0 || a > width ? [] : [{ x: a, y: y(v) }, { x: b, y: y(v) }];
      });
      if (points.length) out.push(line(points, color));
    };
    for (const m of drawing.marks) stairs(m.steps, m.color);
    const taken: number[] = []; // belegte Höhen der Schilder
    // Eigene waagerechte Linien benennen: Sie haben die gleichen Farben wie die Marken
    for (const o of chart.getOverlays({ groupId: 'mine' })) {
      const v = o.points[0]?.value;
      if (!o.visible || v === undefined || (o.name !== 'horizontalStraightLine' && o.name !== 'horizontalRayLine') || !see(v)) continue;
      const at = y(v) > MARKET_LINE + 24 ? y(v) - 12 : Math.max(MARKET_LINE + 11, y(v) + 12);
      if (width < 290) taken.push(at); // schmales Handy: nicht neben ein anderes Schild
      out.push({ type: 'text', ignoreEvent: true, attrs: { x: 5, y: at, text: `Deine Linie ${dec(v, digits)}`, align: 'left', baseline: 'middle' }, styles: { style: 'fill', color: (o.styles?.line as { color?: string } | undefined)?.color ?? context.text, backgroundColor: `${context.back}cc`, size: 12, weight: 600, borderSize: 0, borderRadius: 4, paddingLeft: 5, paddingRight: 5, paddingTop: 2, paddingBottom: 2 } });
    }
    const top = legendHeight(chart) + 12; // unter den Werten der Kerze am Fadenkreuz
    const floor = Math.min(bounding.height, context.floor), low = floor - (past ? 64 : running ? 32 : 11); // zurückgeschoben steht unten rechts der Knopf zum neuesten Kurs
    // Schilder nie übereinander, nie außerhalb und nie auf dem Text unten
    const place = (m: TrendMark, wish: number[], text: string) => {
      const free = (v: number) => v >= MARKET_LINE + 11 && v <= low && taken.every((t) => Math.abs(t - v) >= 20);
      const at = wish.find(free) ?? Array.from({ length: 30 }, (_, i) => wish[0]! + (i % 2 ? -10 : 10) * (i >> 1)).find(free);
      if (at === undefined) return;
      taken.push(at);
      out.push({ type: 'text', ignoreEvent: true, attrs: { x: width - 5, y: at, text, align: 'right', baseline: 'middle' }, styles: { style: 'fill', color: m.color, backgroundColor: `${context.back}cc`, size: 12, weight: 600, borderSize: 0, borderRadius: 4, paddingLeft: 5, paddingRight: 5, paddingTop: 2, paddingBottom: 2 } });
    };
    // Außerhalb des Bildes: am Rand mit Preis und Pfeil, die Kerzen bleiben dadurch groß
    const middle = yAxis!.convertFromPixel(bounding.height / 2), far = marks.filter((m) => !see(m.price)), up = far.filter((m) => m.price > middle).sort((a, b) => b.price - a.price), down = far.filter((m) => m.price <= middle).sort((a, b) => a.price - b.price);
    context.edge = { top: up.length ? top + up.length * 20 - 10 : 0, bottom: bounding.height - low + (down.length ? down.length * 20 - 8 : -8) };
    up.forEach((m, i) => place(m, [top + i * 20], `${m.name} ${dec(m.price, digits)} ↑`));
    down.forEach((m, i) => place(m, [low - 1 - i * 20], `${m.name} ${dec(m.price, digits)} ↓`));
    for (const m of marks.filter((n) => see(n.price))) {
      const at = y(m.price);
      place(m, m.below ? [at + 12, at - 12] : [at - 12, at + 12], m.name);
    }
    if (running) {
      const a = x(running.t) + space / 2;
      if (a > 0 && a < bounding.width) out.push(line([{ x: a, y: 0 }, { x: a, y: bounding.height - 20 }], `${context.text}77`, { style: 'dashed', dashedValue: [1, 4], size: 1 }), label(Math.min(a + 30, bounding.width - 5), floor - 11, running.text, context.text, { align: 'right' }));
    }
    return out;
  },
  createYAxisFigures: ({ chart, overlay, bounding, yAxis }) => {
    const drawing = overlay.extendData as TrendDrawing, { last, digits } = drawing, marks = marksAt(drawing, seen(chart, drawing.step).to), taken: [number, number][] = []; // belegte Höhen: Kurs mit Countdown, dann eine Marke nach der anderen
    if (last !== null) { const y = yAxis!.convertToPixel(last); taken.push([y - 10, y + 26]); }
    return marks.filter((m) => visible(yAxis!)(m.price)).map((m) => {
      const at = yAxis!.convertToPixel(m.price), free = (y: number) => taken.every(([a, b]) => y + 10 <= a || y - 10 >= b) && y >= 10 && y <= bounding.height - 10;
      const spots = [at, ...taken.flatMap(([a, b]) => [a - 10, b + 10])].filter(free).sort((a, b) => Math.abs(a - at) - Math.abs(b - at)), y = spots[0] ?? at;
      taken.push([y - 10, y + 10]);
      return label(0, y, dec(m.price, digits), m.color);
    });
  },
});

let done = false;
export function register(): void {
  if (done) return;
  done = true;
  custom.forEach((o) => registerOverlay(o));
  // Der Baukasten verlangt 2 Pixel genaues Treffen einer Linie. Für Finger sind es hier 11.
  const Line = getFigureClass<never, never>('line')!;
  const around = [0, 45, 90, 135, 180, 225, 270, 315].flatMap((a) => [5, 11].map((r) => ({ x: Math.cos((a * Math.PI) / 180) * r, y: Math.sin((a * Math.PI) / 180) * r })));
  registerFigure<never, never>({
    name: 'line', draw: (ctx, attrs, styles) => new Line({ name: 'line', attrs, styles } as never).draw(ctx),
    checkEventOn: (p, attrs) => [{ x: 0, y: 0 }, ...around].some((d) => utils.checkCoordinateOnLine({ x: p.x + d.x, y: p.y + d.y }, attrs)),
  });
  const line = (key: string, title: string) => ({ key, title: `${title}: `, type: 'line' });
  const closes = (d: KLineData[]) => d.map((b) => b.close);
  registerIndicator<{ dif?: number; dea?: number; macd?: number }, number>({
    name: 'MACD', shortName: 'MACD', calcParams: [12, 26, 9], calc: (d, i) => macd(closes(d), i.calcParams),
    figures: [line('dif', 'MACD'), line('dea', 'Signal'), {
      key: 'macd', title: 'Abstand: ', type: 'bar', baseValue: 0,
      styles: ({ data: { prev, current } }) => { const v = current?.macd ?? 0, color = v < 0 ? context.down : context.up; return { style: 'fill', color: color + (v < 0 === (v < (prev?.macd ?? 0)) ? 'cc' : '66') }; },
    }],
  });
  registerIndicator<{ k?: number; d?: number }, number>({ name: 'STOCH', shortName: 'Stoch', precision: 1, calcParams: [14, 3, 3], calc: (d, i) => stochastic(d as Candle[], i.calcParams), figures: [line('k', 'K'), line('d', 'D')] });
  // Volumen-Profil: liegt hinter den Kerzen und beginnt am linken Rand. convertToPixel des Baukastens rundet, deshalb hier die eigene Rechnung.
  registerIndicator<object, number>({
    name: 'VP', shortName: '', zLevel: -1, figures: [], calc: (d) => d.map(() => ({})),
    draw: ({ ctx, chart, bounding: { width, height }, yAxis }) => {
      const list = inView(chart), { from, to } = yAxis.getRange(), y = (price: number) => (1 - (price - from) / (to - from)) * height;
      const span = Math.max(...list.map((c) => c.high)) - Math.min(...list.map((c) => c.low)), p = list.length ? profile(slices(list, context.fine, context.minutes), stepFor((to - from) / height, span, 10 ** -context.tick)) : null;
      if (!p) return true;
      const scale = (width * WIDEST) / p.rows.reduce((a, b) => Math.max(a, b)), edge = (i: number) => y(p.low + i * p.step);
      ctx.beginPath();
      ctx.moveTo(0, edge(0));
      p.rows.forEach((v, i) => { ctx.lineTo(v * scale, edge(i)); ctx.lineTo(v * scale, edge(i + 1)); });
      ctx.lineTo(0, edge(p.rows.length));
      ctx.closePath();
      ctx.fillStyle = `${context.dim}59`;
      ctx.fill();
      return true;
    },
  });
  registerIndicator<{ atr?: number }, number>({ name: 'ATR', shortName: 'ATR', calcParams: [14], calc: (d, i) => atrLine(d as Candle[], i.calcParams), figures: [line('atr', 'ATR')] });
}
