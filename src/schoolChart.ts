// Kleine Kerzenbilder als SVG für Lektionen und Übungen. Farben kommen aus style.css.
import type { Bar } from './signals';
import { esc } from './format';

export type Tone = 'up' | 'down' | 'text';
export interface Marks {
  points?: { i: number; high: boolean; text: string }[];
  levels?: { y: number; text: string; tone?: Tone; from?: number }[]; // waagerechte Linien
  lines?: [number, number, number, number][]; // Trendlinien: Kerze, Kurs, Kerze, Kurs
  band?: { i: number; tone: Tone }; // hervorgehobene Kerze
}
export type AverageName = 10 | 20 | 50 | 200; // 10: mitlaufende Ausstiegsmarke der Trendfolge
export interface Picture extends Marks { bars: Bar[]; label: string; averages?: { values: number[]; name: AverageName }[]; future?: number; pick?: number | null; price?: (n: number) => string }
const W = 340, H = 250, TOP = 22, BOTTOM = 22, AXIS = 58; // AXIS: Platz für Preise rechts

export const slotOf = (x: number, width: number, count: number, axis: boolean) => Math.max(0, Math.min(count - 1, Math.floor((x / width) * W / ((W - (axis ? AXIS : 0)) / count))));

export function draw(p: Picture): string {
  const { bars, price } = p, plot = W - (price ? AXIS : 0), slot = plot / bars.length, body = Math.max(1.6, Math.min(slot * 0.66, 12));
  const ys = [...bars.flatMap((b) => [b.h, b.l]), ...(p.levels ?? []).map((l) => l.y)];
  const max = Math.max(...ys), min = Math.min(...ys), n = (v: number) => v.toFixed(1);
  const x = (i: number) => (i + 0.5) * slot, y = (v: number) => TOP + ((max - v) / (max - min || 1)) * (H - TOP - BOTTOM);
  // Beschriftung bleibt im Bild und weicht der vorigen aus.
  const placed: { x: number; y: number; w: number }[] = [];
  const text = (tx: number, ty: number, s: string, cls: string, step: number) => {
    const w = s.length * 6.2, cx = Math.max(w / 2 + 2, Math.min(plot - w / 2 - 2, tx));
    let cy = Math.max(11, Math.min(H - 5, ty));
    for (let k = 0; k < 6 && placed.some((q) => Math.abs(q.x - cx) < (q.w + w) / 2 && Math.abs(q.y - cy) < 13); k++) cy = cy + step < 11 || cy + step > H - 5 ? cy - step * (k + 1) : cy + step;
    placed.push({ x: cx, y: cy, w });
    return `<text x="${n(cx)}" y="${n(cy)}" class="${cls}">${esc(s)}</text>`;
  };
  const out: string[] = [];
  if (p.future) out.push(`<rect x="${n(plot - p.future * slot)}" y="0" width="${n(p.future * slot)}" height="${H}" class="s-future"/>`);
  if (p.band) out.push(`<rect x="${n(x(p.band.i) - slot / 2)}" y="0" width="${n(slot)}" height="${H}" class="s-band ${p.band.tone}"/>`);
  if (price) for (const f of [0, 0.5, 1]) { const v = max - (max - min) * f; out.push(`<path d="M0 ${n(y(v))}H${plot}" class="s-grid"/><text x="${W}" y="${n(y(v) + 4)}" class="s-price">${esc(price(v))}</text>`); }
  bars.forEach((b, i) => {
    const t = Math.min(y(b.o), y(b.c));
    out.push(`<path d="M${n(x(i))} ${n(y(b.h))}V${n(y(b.l))}" class="s-wick ${b.c >= b.o ? 'up' : 'down'}"/><rect x="${n(x(i) - body / 2)}" y="${n(t)}" width="${n(body)}" height="${n(Math.max(1, Math.abs(y(b.o) - y(b.c))))}" class="s-body ${b.c >= b.o ? 'up' : 'down'}"/>`);
  });
  for (const a of p.averages ?? []) {
    const d = a.values.map((v, i) => (Number.isFinite(v) && v <= max && v >= min ? `${n(x(i))} ${n(y(v))}` : '')).reduce((s, q, i, all) => (q ? `${s}${all[i - 1] ? 'L' : 'M'}${q}` : s), '');
    out.push(`<path d="${d}" class="s-ema s-ema${a.name}"/>`);
  }
  for (const [i, v, j, w] of p.lines ?? []) out.push(`<path d="M${n(x(i))} ${n(y(v))}L${n(x(j))} ${n(y(w))}" class="s-line"/>`);
  const labels: string[] = [];
  for (const l of p.levels ?? []) {
    out.push(`<path d="M${n(l.from === undefined ? 0 : x(l.from))} ${n(y(l.y))}H${plot}" class="s-level ${l.tone ?? 'text'}"/>`);
    if (l.text) labels.push(text(l.from === undefined ? 0 : x(l.from) + l.text.length * 3.1, y(l.y) - 5, l.text, `s-label ${l.tone ?? 'text'}`, 13));
  }
  for (const m of p.points ?? []) {
    const b = bars[m.i];
    if (!b) continue;
    const py = m.high ? y(b.h) - 5 : y(b.l) + 5;
    out.push(`<circle cx="${n(x(m.i))}" cy="${n(py)}" r="2.6" class="s-dot"/>`);
    labels.push(text(x(m.i), m.high ? py - 7 : py + 15, m.text, 's-label text', m.high ? -13 : 13));
  }
  if (p.pick !== undefined && p.pick !== null) out.push(`<rect x="${n(x(p.pick) - Math.max(slot, 9) / 2)}" y="1" width="${n(Math.max(slot, 9))}" height="${H - 2}" rx="3" class="s-pick"/>`);
  return `<svg class="s-chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(p.label)}">${out.join('')}${labels.join('')}</svg>`;
}

/** Schema für Lektionen: Kerzen entlang von Wendepunkten. Wendepunkt k liegt bei Kerze k × per. */
export function sketch(turns: number[], per = 5): Bar[] {
  const out: Bar[] = [];
  let before = turns[0]! - Math.sign(turns[1]! - turns[0]!) * 2;
  for (let i = 0; i <= (turns.length - 1) * per; i++) {
    const k = Math.floor(i / per), part = (i % per) / per, a = turns[k]!, b = turns[k + 1] ?? a;
    const c = a + (b - a) * part + (part > 0.3 && part < 0.7 ? [1.8, -1.6, 1.2][i % 3]! : 0);
    const wick = [1.1, 0.7, 1.4][i % 3]!;
    out.push({ t: i, o: before, c, h: Math.max(before, c) + wick, l: Math.min(before, c) - wick, v: 0 });
    before = c;
  }
  return out;
}
export const addBar = (list: Bar[], c: number, wick = 1): Bar[] => { const o = list.at(-1)!.c; return [...list, { t: list.length, o, c, h: Math.max(o, c) + wick, l: Math.min(o, c) - wick, v: 0 }]; };
