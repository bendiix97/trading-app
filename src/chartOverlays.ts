// Eigene Zeichenwerkzeuge und Indikatoren für den Chart-Baukasten KLineChart.
import { getFigureClass, registerFigure, registerIndicator, registerOverlay, utils, type KLineData, type OverlayFigure, type OverlayTemplate } from 'klinecharts';
import type { Fees, Side } from './calc';
import { atrLine, macd, position, stochastic, type Candle } from './chartTools';
import { dec } from './format';

/** Vom Chart gesetzt: Nachkommastellen, Geldzeichen und Gebühren des gewählten Coins. */
export const context = { tick: 1, sign: '€', fees: (_: Side): Fees => ({ entry: null, stop: null, target: null, open: null }), up: '#3fe3a4', down: '#ff9498', text: '#fff', back: '#000' };
export const ratio = (n: number) => (n > 0 ? `1 : ${dec(Math.floor(n * 100 + 1e-9) / 100)}` : 'kein Gewinn');
export const roundTick = (v: number) => Number(v.toFixed(context.tick));
export const plus = (n: number) => `${n < 0 ? '−' : '+'}${dec(Math.abs(n))} %`;
export interface Extra { color: number; text: string }

const label = (x: number, y: number, text: string, color: string, more = {}): OverlayFigure => ({
  type: 'text', ignoreEvent: true, attrs: { x, y, text, align: 'left', baseline: 'middle', ...more },
  styles: { style: 'fill', color: context.back, backgroundColor: color, size: 12, weight: 600, borderSize: 0, borderRadius: 4, paddingLeft: 5, paddingRight: 5, paddingTop: 3, paddingBottom: 3 },
});
const rect = (x: number, y: number, x2: number, y2: number, color: string, alpha: string): OverlayFigure => ({
  type: 'rect', attrs: { x: Math.min(x, x2), y: Math.min(y, y2), width: Math.abs(x2 - x), height: Math.abs(y2 - y) }, styles: { style: 'stroke_fill', color: color + alpha, borderColor: color, borderSize: 1 },
});

const positionTool = (side: Side): OverlayTemplate => ({
  name: side, totalStep: 2, needDefaultPointFigure: true, needDefaultYAxisFigure: true,
  createPointFigures: ({ coordinates: [a, s, z], overlay: { points }, bounding }) => {
    if (!a || !s || !z) return [];
    const [entry, stop, target] = points.map((p) => roundTick(p.value!)) as [number, number, number];
    const p = position(side, entry, stop, target, context.fees(side));
    const x = Math.min(a.x, s.x), right = Math.max(a.x, s.x), dir = target > entry ? 1 : -1;
    // Beschriftung innen, solange Platz ist, und nie außerhalb des Bildes
    const put = (y: number, inside: number) => Math.min(Math.max(y + (Math.abs(y - a.y) > 46 ? inside : -inside), 12), bounding.height - 12);
    const out = [rect(x, a.y, right, z.y, context.up, '2e'), rect(x, a.y, right, s.y, context.down, '2e'), { type: 'line', attrs: { coordinates: [{ x, y: a.y }, { x: right, y: a.y }] }, styles: { color: context.text, size: 1.5 } }];
    if (!p) return out;
    return [...out,
      label(x + 3, put(z.y, 13 * dir), `Ziel ${dec(target, context.tick)}  ${plus(p.targetPct)}`, context.up), label(x + 3, put(s.y, -13 * dir), `Stop ${dec(stop, context.tick)}  ${plus(p.stopPct)}`, context.down),
      label(x + 3, a.y, `nach Gebühren ${ratio(p.net)}`, p.ok ? context.up : context.down)];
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

const custom: OverlayTemplate[] = [
  positionTool('long'), positionTool('short'),
  {
    name: 'fib', totalStep: 3, needDefaultPointFigure: true, needDefaultYAxisFigure: true,
    createPointFigures: ({ coordinates: [a, b], overlay: { points }, bounding }) => {
      if (!a || !b) return [];
      const from = points[0]!.value!, to = points[1]!.value!, x = Math.min(a.x, b.x);
      const levels = [0, 0.236, 0.382, 0.5, 0.618, 0.786, 1].map((r) => ({ r, y: b.y + (a.y - b.y) * r }));
      return [
        { type: 'line', attrs: levels.map(({ y }) => ({ coordinates: [{ x, y }, { x: bounding.width, y }] })) },
        { type: 'line', attrs: { coordinates: [a, b] }, styles: { style: 'dashed' } },
        { type: 'text', ignoreEvent: true, attrs: levels.map(({ r, y }) => ({ x: x + 2, y, text: `${dec(r * 100, 1, 0)} %  ${dec(to + (from - to) * r, context.tick)}`, baseline: 'bottom' })), styles: { color: context.text, backgroundColor: 'transparent', borderSize: 0, size: 11, paddingLeft: 0, paddingBottom: 1 } },
      ];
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

/** Feste Linie mit Preis über die ganze Breite. Nicht antippbar, damit Zeichnen und Wischen wie gewohnt gehen. */
export interface Level { name: string; price: number; color: string; place: 'above' | 'on' | 'below' }
custom.push({
  name: 'level', totalStep: 1,
  createPointFigures: ({ coordinates: [a], overlay, bounding }) => {
    if (!a) return [];
    const l = overlay.extendData as Level, dy = l.place === 'above' ? -11 : l.place === 'below' ? 11 : 0;
    return [
      { type: 'line', ignoreEvent: true, attrs: { coordinates: [{ x: 0, y: a.y }, { x: bounding.width, y: a.y }] }, styles: { color: l.color, size: 2 } },
      { ...label(l.place === 'on' ? 104 : 4, a.y + dy, `${l.name} ${dec(l.price, 0)}`, l.color) },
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
      label(Math.min(Math.max(x, 52), bounding.width - 52), bounding.height - 12 - 22 * row, n === 1 ? '1 Kerze fehlt' : `${n} Kerzen fehlen`, context.text, { align: 'center' }),
    ];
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
  registerIndicator<{ atr?: number }, number>({ name: 'ATR', shortName: 'ATR', calcParams: [14], calc: (d, i) => atrLine(d as Candle[], i.calcParams), figures: [line('atr', 'ATR')] });
}
