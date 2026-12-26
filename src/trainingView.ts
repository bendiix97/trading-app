// Anzeige des Trainings: alte echte Kurse Kerze für Kerze, mit eigenen Trades. Der Stand bleibt gespeichert, auch mitten im Trade.
import { unpack } from './archive';
import type { Side } from './calc';
import { COINS, type Coin } from './coins';
import { dec, esc, usd } from './format';
import { draw, type Marks } from './schoolChart';
import { ema, type Bar } from './signals';
import { atrAt, begin, byHand, checks, DAY_LIMIT, DAY_STOP, ENOUGH, plan, settle, signal, stats, STEP, usRange, VIEW, type Closed, type Entry, type Open } from './training';
import { readLocal, writeLocal } from './store';

export const TITLE = 'Daytrading', PAGE = 'training-day';
const FAST = { one: '15 Min.', many: '1 Std.', n: 4 };
const HOW = { target: 'Ziel erreicht', stop: 'Stop erreicht', time: 'Nach 24 Stunden beendet', hand: 'Selbst beendet' };
const KEEP = 1000;

// ---- Speicher ----
interface Run { key: string; i: number; from: number; trade: Open | null; last: (Closed & { trade: Open }) | null } // from: Startkerze
interface Saved { run: Run | null; log: Entry[]; seen: Record<string, number[]> }
const KEY = 'training-day-v1';
const num = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
function load(): Saved {
  const x = readLocal<Partial<Saved> | null>(KEY, null);
  const log = (Array.isArray(x?.log) ? x.log : []).filter((e) => num(e?.t) && num(e.r) && typeof e.coin === 'string' && Object.hasOwn(HOW, e.how) && (e.side === 'long' || e.side === 'short'));
  return { run: x?.run ?? null, log, seen: x?.seen && typeof x.seen === 'object' ? x.seen : {} };
}
const okTrade = (t: Open | null, i: number) => t === null || ((t?.side === 'long' || t?.side === 'short') && [t.at, t.entry, t.stop, t.target].every(num) && t.at <= i && plan(t.side, t.entry, t.stop) !== null);
const usable = (r: Run | null, bars: Bar[]): r is Run => !!r && Number.isInteger(r.i) && Number.isInteger(r.from) && r.from >= 55 && r.from <= r.i && r.i < bars.length && okTrade(r.trade, r.i) && (r.last === null || (num(r.last?.r) && Object.hasOwn(HOW, r.last.how) && !!r.last.trade && okTrade(r.last.trade, r.i)));
const signed = (r: number, digits = 2) => `${r < -0.004 ? '−' : r > 0.004 ? '+' : ''}${dec(Math.abs(r), digits)} R`;
export function trainingLine(): string {
  const { log } = load(), s = stats(log);
  return s.n ? `${s.n} ${s.n === 1 ? 'Trade' : 'Trades'}, zusammen ${signed(s.sum, 1)}` : '15-Minuten-Chart, Bitcoin, Ethereum, Solana';
}

// ---- Archiv ----
interface Index { day: Record<string, number> }
const files = new Map<string, Promise<unknown>>();
function file(name: string): Promise<unknown> {
  let f = files.get(name);
  if (!f) {
    if (files.size > 12) files.clear();
    f = fetch(`./training/${name}.json`, { signal: AbortSignal.timeout(15_000) }).then((r) => { if (!r.ok) throw new Error(`Status ${r.status}`); return r.json(); });
    f.catch(() => files.delete(name));
    files.set(name, f);
  }
  return f;
}
const clockF = new Intl.DateTimeFormat('de-DE', { timeZone: 'Europe/Berlin', weekday: 'short', hour: '2-digit', minute: '2-digit' });
const dateF = new Intl.DateTimeFormat('de-DE', { timeZone: 'Europe/Berlin', day: '2-digit', month: '2-digit', year: 'numeric' });

export function training(root: HTMLElement): void {
  const head = `<a class="back" href="#schule">‹ Chart-Schule</a><h3>${TITLE}</h3>`;
  let saved = load(), run: Run, bars: Bar[] = [], digits = 0, name = '';
  let setup: { side: Side; atr: number } | null = null, note = '';
  const alive = () => root.dataset.page === PAGE;
  const save = () => writeLocal(KEY, { ...saved, run });
  const money = (v: number) => usd(v, digits);

  async function open(key: string): Promise<void> {
    const data = unpack(await file(key), STEP);
    ({ bars, digits } = data);
    name = COINS[key.split('-')[1] as Coin].name;
  }
  async function start(fresh: boolean): Promise<void> {
    root.innerHTML = `${head}<section class="card"><p role="status">Kerzen werden geladen …</p></section>`;
    setup = null; note = '';
    try {
      const index = (await file('index')) as Index;
      const keys = Object.entries(index.day).flatMap(([c, n]) => Array.from({ length: n }, (_, i) => `day-${c}-${i}`));
      if (!fresh && saved.run && keys.includes(saved.run.key)) {
        await open(saved.run.key);
        if (!alive()) return;
        if (usable(saved.run, bars)) { run = saved.run; return paint(); }
      }
      for (const key of keys.map((k) => [Math.random(), k] as const).sort((a, b) => a[0] - b[0]).map(([, k]) => k)) {
        await open(key);
        if (!alive()) return;
        const seen = Array.isArray(saved.seen[key]) ? saved.seen[key].filter(num) : [], i = begin(bars, Math.random, seen);
        if (i === null) continue;
        saved.seen = { ...saved.seen, [key]: [...seen, bars[i]!.t] };
        run = { key, i, from: i, trade: null, last: null };
        save();
        return paint();
      }
      saved.seen = {}; // alles gezeigt: von vorn
      return void start(true);
    } catch (e) {
      console.warn('Training', e);
      if (!alive()) return;
      root.innerHTML = `${head}<section class="card warn"><b>Die Kerzen konnten nicht geladen werden.</b><p>Prüf deine Verbindung.</p><button type="button" class="button" id="t-again">Noch einmal versuchen</button></section>`;
      root.querySelector<HTMLElement>('#t-again')!.onclick = () => void start(fresh);
    }
  }

  function finish(c: Closed): void {
    const t = run.trade!;
    saved.log = [...saved.log, { t: bars[t.at]!.t + STEP, coin: name, side: t.side, r: Math.round(c.r * 1e4) / 1e4, how: c.how, rule: t.rule }].slice(-KEEP);
    run.last = { ...c, trade: t };
    run.trade = null;
  }
  /** Bis zu n Kerzen weiter. Endet, sobald ein Trade zu Ende ist. */
  function go(n: number): void {
    const missed: number[] = [];
    note = '';
    for (let k = 0; k < n && run.i < bars.length - 1; k++) {
      if (!run.trade && signal(bars, run.i) && !(run.last && run.last.trade.at === run.i)) missed.push(run.i);
      run.i++;
      const c = run.trade && settle(run.trade, bars, run.i);
      if (c) { finish(c); break; }
    }
    if (missed.length) { const i = missed[0]!; note = `Um ${clockOf(i)} schloss der Kurs zum ersten Mal ${signal(bars, i) === 'long' ? 'über' : 'unter'} der US-Spanne.`; }
    save(); paint();
  }
  const clockOf = (i: number) => `${clockF.format((bars[i]!.t + STEP) * 1000).split(', ').at(-1)} Uhr`;
  const atEnd = () => run.i >= bars.length - 1;
  const stopOf = (s: NonNullable<typeof setup>) => bars[run.i]!.c - (s.side === 'long' ? 1 : -1) * s.atr * atrAt(bars, run.i);

  function marks(from: number): Marks {
    const levels: NonNullable<Marks['levels']> = [];
    const t = run.trade ?? (run.last && run.last.trade.at >= from ? run.last.trade : null);
    const u = usRange(bars, run.i);
    if (u && !t && !setup) levels.push({ y: u.high, text: 'US-Hoch', from: Math.max(0, u.from - from) }, { y: u.low, text: 'US-Tief', from: Math.max(0, u.from - from) });
    const lines = (entry: number, stop: number, target: number | null) => { levels.push({ y: entry, text: 'Einstieg' }, { y: stop, text: 'Stop', tone: 'down' }); if (target !== null) levels.push({ y: target, text: 'Ziel', tone: 'up' }); };
    if (t) lines(t.entry, t.stop, t.target);
    else if (setup) { const entry = bars[run.i]!.c, p = plan(setup.side, entry, stopOf(setup)); if (p) lines(entry, p.stop, p.target); }
    return { levels, band: t && t.at >= from ? { i: t.at - from, tone: t.side === 'long' ? 'up' : 'down' } : undefined };
  }

  function panel(): string {
    const b = bars[run.i]!, steps = `<div class="t-two"><button type="button" id="t-one">+ ${FAST.one}</button><button type="button" id="t-many">+ ${FAST.many}</button></div>`;
    if (run.last) {
      const l = run.last, list = checks(l.trade, bars);
      return `<div role="status"><h2 class="${l.r > 0 ? 'up' : 'down'}">${HOW[l.how]}: ${signed(l.r)}</h2>${l.both ? '<p>Stop und Ziel lagen in derselben Kerze. Gezählt wird der Stop.</p>' : ''}</div>
        <ul class="t-checks">${list.map(([ok, x]) => `<li class="${ok ? 'up' : 'down'}"><span aria-hidden="true">${ok ? '✓' : '✗'}</span><span class="sr">${ok ? 'erfüllt' : 'nicht erfüllt'}: </span><b>${esc(x)}</b></li>`).join('')}</ul>
        ${!atEnd() && run.i + DAY_LIMIT < bars.length ? '<button type="button" class="button main" id="t-on">Hier weitermachen</button><button type="button" class="button" id="t-new">Neuer Ausschnitt</button>' : '<button type="button" class="button main" id="t-new">Neuer Ausschnitt</button>'}`;
    }
    if (run.trade) {
      if (atEnd()) return '<h2>Die Daten enden hier</h2><p>Der Trade zählt nicht.</p><button type="button" class="button main" id="t-new">Neuer Ausschnitt</button>';
      const now = byHand(run.trade, bars, run.i).r;
      return `<div class="row"><span><b>${run.trade.side === 'long' ? 'Long' : 'Short'} läuft</b><small>Wenn du jetzt beendest</small></span><strong class="${now > 0 ? 'up' : 'down'}">${signed(now)}</strong></div>${steps}<div class="t-two"><button type="button" id="t-end">Bis Stop oder Ziel</button><button type="button" id="t-close">Jetzt beenden</button></div>`;
    }
    if (setup) {
      const p = plan(setup.side, b.c, stopOf(setup)), way = (v: number) => `${dec(Math.abs(v / b.c - 1) * 100, 1)} %`;
      const choose = `<div class="picker"><button type="button" id="t-less" aria-label="Stop näher" ${setup.atr <= 0.5 ? 'disabled' : ''}>−</button><p role="status">Stop: ${dec(setup.atr, 1)} ATR</p><button type="button" id="t-more" aria-label="Stop weiter weg" ${setup.atr >= 8 ? 'disabled' : ''}>+</button></div>`;
      return `<h2>${setup.side === 'long' ? 'Long' : 'Short'} planen</h2>${choose}
        ${p ? `<div class="row"><span>Einstieg</span><b>${money(b.c)}</b></div><div class="row"><span>Stop</span><b>${money(p.stop)} (${way(p.stop)})</b></div><div class="row"><span>Ziel 1:2</span><b>${money(p.target)} (${way(p.target)})</b></div><div class="row"><span>Gebühren vom Risiko</span><b class="${p.feeR > 0.2 ? 'down' : ''}">${dec(p.feeR * 100, 0)} %</b></div>` : '<p class="down">Mit diesem Stop geht der Trade nicht.</p>'}
        <button type="button" class="button main" id="t-start" ${p ? '' : 'disabled'}>Trade starten</button><button type="button" class="button" id="t-cancel">Zurück</button>`;
    }
    const left = run.i + DAY_LIMIT < bars.length;
    if (!left) return '<h2>Dieser Ausschnitt ist zu Ende</h2><button type="button" class="button main" id="t-new">Neuer Ausschnitt</button>';
    return `${note ? `<p role="status">${note}</p>` : ''}<div class="t-two"><button type="button" id="t-long" class="up">Long</button><button type="button" id="t-short" class="down">Short</button></div>${steps}<button type="button" class="button" id="t-new">Neuer Ausschnitt</button>`;
  }
  function results(): string {
    const s = stats(saved.log);
    if (!s.n) return '';
    const line = (label: string, list: Entry[]) => { const x = stats(list); return x.n ? `<div class="row"><span><b>${label}</b><small>${x.wins} von ${x.n} gewonnen</small></span><strong>${signed(x.mean)}</strong></div>` : ''; };
    const text = { more: `Noch ${ENOUGH - s.n} ${ENOUGH - s.n === 1 ? 'Trade' : 'Trades'} bis zur Auswertung.`, plus: 'Klar im Plus. Glück ist damit unwahrscheinlicher, aber nicht ausgeschlossen.', minus: 'Klar im Minus.', open: 'Noch nicht von Zufall zu unterscheiden.' }[s.verdict];
    return `<section class="card"><h2>Dein Ergebnis pro Trade</h2>${line('Alle Trades', saved.log)}${line('Nach den Regeln', saved.log.filter((e) => e.rule))}${line('Eigene Entscheidungen', saved.log.filter((e) => !e.rule))}<p>${text}</p>
      <details><summary>Letzte Trades</summary>${saved.log.slice(-10).reverse().map((e) => `<div class="row"><span>${esc(e.coin)}, ${e.side === 'long' ? 'Long' : 'Short'}<small>${dateF.format(e.t * 1000)}, ${HOW[e.how]}</small></span><b class="${e.r > 0 ? 'up' : 'down'}">${signed(e.r)}</b></div>`).join('')}<button type="button" class="button" id="t-reset">Ergebnis löschen</button></details></section>`;
  }

  function paint(): void {
    const from = Math.max(0, run.i + 1 - VIEW), shown = bars.slice(from, run.i + 1);
    const lead = Math.max(0, from - 200), c = bars.slice(lead, run.i + 1).map((b) => b.c);
    const averages = ([20, 50] as const).map((n) => ({ name: n, values: ema(c, n).slice(from - lead) }));
    const state = `${clockF.format((bars[run.i]!.t + STEP) * 1000)} Uhr`;
    root.innerHTML = `${head}
      <section class="card practice"><div class="t-top"><b>${esc(name)}</b><span>${state}</span></div>
        ${draw({ bars: shown, ...marks(from), averages, price: (v) => money(v), label: `${name}, ${shown.length} Kerzen, letzter Schluss ${money(bars[run.i]!.c)}` })}
        <small>Echte Kerzen von Kraken Futures. Das Datum steht nach dem Trade unter „Letzte Trades“.</small></section>
      <section class="card" id="t-panel">${panel()}</section>
      ${results()}
      <p class="fine">Kosten sind eingerechnet: 0,05 % beim Einstieg, 0,02 % am Ziel, 0,07 % am Stop.</p>`;
    const on = (q: string, f: () => void) => { const e = root.querySelector<HTMLElement>(q); if (e) e.onclick = () => { f(); root.querySelector<HTMLElement>(q)?.focus({ preventScroll: true }); }; };
    on('#t-one', () => go(1));
    on('#t-many', () => go(FAST.n));
    on('#t-end', () => go(Infinity));
    on('#t-close', () => { finish(byHand(run.trade!, bars, run.i)); save(); paint(); });
    const side = (s: Side) => () => { setup = { side: s, atr: DAY_STOP }; paint(); };
    on('#t-long', side('long'));
    on('#t-short', side('short'));
    on('#t-cancel', () => { setup = null; paint(); });
    on('#t-less', () => { setup!.atr -= 0.5; paint(); });
    on('#t-more', () => { setup!.atr += 0.5; paint(); });
    on('#t-start', () => {
      const entry = bars[run.i]!.c, p = plan(setup!.side, entry, stopOf(setup!));
      if (!p) return;
      const t = { side: setup!.side, at: run.i, entry, stop: p.stop, target: p.target };
      run.trade = { ...t, rule: checks(t, bars).every(([ok]) => ok) };
      setup = null; note = '';
      save(); paint();
    });
    on('#t-on', () => { run.last = null; save(); paint(); });
    on('#t-new', () => { void start(true); scrollTo(0, 0); });
    on('#t-reset', () => { if (!confirm('Alle Ergebnisse dieses Trainings löschen?')) return; saved.log = []; save(); paint(); });
  }
  void start(false);
}
