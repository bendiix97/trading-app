// Anzeige des Trainings: alte echte Kurse Kerze für Kerze, mit eigenen Trades. Der Stand bleibt gespeichert, auch mitten im Trade.
import { unpack } from './archive';
import type { Side } from './calc';
import { COINS, type Coin } from './coins';
import { dec, esc, usd } from './format';
import { draw, type Marks } from './schoolChart';
import { ema, type Bar } from './signals';
import { atrAt, begin, byHand, checks, closes, DAY_LIMIT, DAY_STOP, ENOUGH, green, plan, readLights, settle, signal, stats, STEP, TREND_STOPS, usRange, VIEW, type Closed, type Course, type Entry, type Lights, type Open } from './training';
import { readLocal, writeLocal } from './store';

export const COURSES: { id: Course; title: string }[] = [{ id: 'day', title: 'Daytrading' }, { id: 'trend', title: 'Trendfolge 1:2' }];
const FAST = { day: { one: '15 Min.', many: '1 Std.', n: 4 }, trend: { one: '1 Tag', many: '1 Woche', n: 7 } };
const HOW = { target: 'Ziel erreicht', stop: 'Stop erreicht', time: 'Nach 24 Stunden beendet', hand: 'Selbst beendet' };
const KEEP = 1000;

// ---- Speicher ----
interface Run { key: string; i: number; from: number; trade: Open | null; last: (Closed & { trade: Open }) | null } // from: Startkerze
interface Saved { run: Run | null; log: Entry[]; seen: Record<string, number[]> }
const keyOf = (c: Course) => `training-${c}-v1`;
const num = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
function load(c: Course): Saved {
  const x = readLocal<Partial<Saved> | null>(keyOf(c), null);
  const log = (Array.isArray(x?.log) ? x.log : []).filter((e) => num(e?.t) && num(e.r) && typeof e.coin === 'string' && Object.hasOwn(HOW, e.how) && (e.side === 'long' || e.side === 'short'));
  return { run: x?.run ?? null, log, seen: x?.seen && typeof x.seen === 'object' ? x.seen : {} };
}
const okTrade = (t: Open | null, i: number) => t === null || ((t?.side === 'long' || t?.side === 'short') && [t.at, t.entry, t.stop, t.target].every(num) && t.at <= i && plan('day', t.side, t.entry, t.stop) !== null);
const usable = (r: Run | null, bars: Bar[]): r is Run => !!r && Number.isInteger(r.i) && Number.isInteger(r.from) && r.from >= 55 && r.from <= r.i && r.i < bars.length && okTrade(r.trade, r.i) && (r.last === null || (num(r.last?.r) && Object.hasOwn(HOW, r.last.how) && !!r.last.trade && okTrade(r.last.trade, r.i)));
const signed = (r: number, digits = 2) => `${r < -0.004 ? '−' : r > 0.004 ? '+' : ''}${dec(Math.abs(r), digits)} R`;
export function trainingLine(c: Course): string {
  const { log } = load(c), s = stats(log);
  return s.n ? `${s.n} ${s.n === 1 ? 'Trade' : 'Trades'}, zusammen ${signed(s.sum, 1)}` : c === 'day' ? '15-Minuten-Chart, Bitcoin, Ethereum, Solana' : 'Tageschart, 48 Coins';
}

// ---- Archiv ----
interface Index { day: Record<string, number>; trend: Record<string, string> }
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

export function training(root: HTMLElement, course: Course): void {
  const { title } = COURSES.find((c) => c.id === course)!, fast = FAST[course], page = `training-${course}`;
  const head = `<a class="back" href="#schule">‹ Chart-Schule</a><h3>${title}</h3>`;
  let saved = load(course), run: Run, bars: Bar[] = [], digits = 0, name = '', lights: Lights;
  let setup: { side: Side; atr: number; days: number | null } | null = null, note = '';
  const alive = () => root.dataset.page === page;
  const save = () => writeLocal(keyOf(course), { ...saved, run });
  const money = (v: number) => usd(v, digits);

  async function open(key: string): Promise<void> {
    const index = (await file('index')) as Index;
    const data = unpack(await file(key), STEP[course]);
    ({ bars, digits } = data);
    const id = key.replace(`${course}-`, '');
    name = course === 'day' ? COINS[id.split('-')[0] as Coin].name : index.trend[id]!;
  }
  async function start(fresh: boolean): Promise<void> {
    root.innerHTML = `${head}<section class="card"><p role="status">Kerzen werden geladen …</p></section>`;
    setup = null; note = '';
    try {
      const index = (await file('index')) as Index;
      lights = readLights(await file('ampel'));
      const keys = course === 'day' ? Object.entries(index.day).flatMap(([c, n]) => Array.from({ length: n }, (_, i) => `day-${c}-${i}`)) : Object.keys(index.trend).map((k) => `trend-${k}`);
      if (!fresh && saved.run && keys.includes(saved.run.key)) {
        await open(saved.run.key);
        if (!alive()) return;
        if (usable(saved.run, bars)) { run = saved.run; return paint(); }
      }
      for (const key of keys.map((k) => [Math.random(), k] as const).sort((a, b) => a[0] - b[0]).map(([, k]) => k)) {
        await open(key);
        if (!alive()) return;
        const seen = Array.isArray(saved.seen[key]) ? saved.seen[key].filter(num) : [], i = begin(course, bars, lights, Math.random, seen);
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
    saved.log = [...saved.log, { t: bars[t.at]!.t + STEP[course], coin: name, side: t.side, r: Math.round(c.r * 1e4) / 1e4, how: c.how, rule: t.rule }].slice(-KEEP);
    run.last = { ...c, trade: t };
    run.trade = null;
  }
  /** Bis zu n Kerzen weiter. Endet, sobald ein Trade zu Ende ist. */
  function go(n: number): void {
    const missed: number[] = [];
    note = '';
    for (let k = 0; k < n && run.i < bars.length - 1; k++) {
      if (!run.trade && signal(course, bars, run.i, lights) && !(run.last && run.last.trade.at === run.i)) missed.push(run.i);
      run.i++;
      const c = run.trade && settle(course, run.trade, bars, run.i);
      if (c) { finish(c); break; }
    }
    if (missed.length) { const i = missed[0]!; note = course === 'day' ? `Um ${clockOf(i)} schloss der Kurs zum ersten Mal ${signal(course, bars, i, lights) === 'long' ? 'über' : 'unter'} der US-Spanne.` : `${run.i - i === 1 ? 'Gestern' : `Vor ${run.i - i} Tagen`} waren Ampel und Ausbruch erfüllt.`; }
    save(); paint();
  }
  const clockOf = (i: number) => `${clockF.format((bars[i]!.t + STEP[course]) * 1000).split(', ').at(-1)} Uhr`;
  const atEnd = () => run.i >= bars.length - 1;
  const stopOf = (s: NonNullable<typeof setup>): number | null => {
    if (course === 'day') return bars[run.i]!.c - (s.side === 'long' ? 1 : -1) * s.atr * atrAt(bars, run.i);
    if (s.days === null) return null;
    const c = closes(bars, run.i, s.days);
    return s.side === 'long' ? c.low : c.high;
  };

  function marks(from: number): Marks {
    const levels: NonNullable<Marks['levels']> = [];
    const t = run.trade ?? (run.last && run.last.trade.at >= from ? run.last.trade : null);
    if (course === 'day') { const u = usRange(bars, run.i); if (u && !t && !setup) levels.push({ y: u.high, text: 'US-Hoch', from: Math.max(0, u.from - from) }, { y: u.low, text: 'US-Tief', from: Math.max(0, u.from - from) }); }
    else if (!t && !setup) levels.push({ y: closes(bars, run.i, 55).high, text: '55-Tage-Hoch' });
    const lines = (entry: number, stop: number, target: number | null) => { levels.push({ y: entry, text: 'Einstieg' }, { y: stop, text: 'Stop', tone: 'down' }); if (target !== null) levels.push({ y: target, text: 'Ziel', tone: 'up' }); };
    if (t) lines(t.entry, t.stop, t.target);
    else if (setup) { const entry = bars[run.i]!.c, stop = stopOf(setup), p = stop === null ? null : plan(course, setup.side, entry, stop); if (p) lines(entry, p.stop, p.target); }
    return { levels, band: t && t.at >= from ? { i: t.at - from, tone: t.side === 'long' ? 'up' : 'down' } : undefined };
  }

  function panel(): string {
    const b = bars[run.i]!, steps = `<div class="t-two"><button type="button" id="t-one">+ ${fast.one}</button><button type="button" id="t-many">+ ${fast.many}</button></div>`;
    if (run.last) {
      const l = run.last, list = checks(course, l.trade, bars, lights);
      return `<div role="status"><h2 class="${l.r > 0 ? 'up' : 'down'}">${HOW[l.how]}: ${signed(l.r)}</h2>${l.both ? '<p>Stop und Ziel lagen in derselben Kerze. Gezählt wird der Stop.</p>' : ''}</div>
        <ul class="t-checks">${list.map(([ok, x]) => `<li class="${ok ? 'up' : 'down'}"><span aria-hidden="true">${ok ? '✓' : '✗'}</span><span class="sr">${ok ? 'erfüllt' : 'nicht erfüllt'}: </span><b>${esc(x)}</b></li>`).join('')}</ul>
        ${course === 'day' && !atEnd() && run.i + DAY_LIMIT < bars.length ? '<button type="button" class="button main" id="t-on">Hier weitermachen</button><button type="button" class="button" id="t-new">Neuer Ausschnitt</button>' : '<button type="button" class="button main" id="t-new">Neuer Ausschnitt</button>'}`;
    }
    if (run.trade) {
      if (atEnd()) return '<h2>Die Daten enden hier</h2><p>Der Trade zählt nicht.</p><button type="button" class="button main" id="t-new">Neuer Ausschnitt</button>';
      const now = byHand(course, run.trade, bars, run.i).r;
      return `<div class="row"><span><b>${run.trade.side === 'long' ? 'Long' : 'Short'} läuft</b><small>Wenn du jetzt beendest</small></span><strong class="${now > 0 ? 'up' : 'down'}">${signed(now)}</strong></div>${steps}<div class="t-two"><button type="button" id="t-end">Bis Stop oder Ziel</button><button type="button" id="t-close">Jetzt beenden</button></div>`;
    }
    if (setup) {
      const stop = stopOf(setup), p = stop === null ? null : plan(course, setup.side, b.c, stop), way = (v: number) => `${dec(Math.abs(v / b.c - 1) * 100, 1)} %`;
      const choose = course === 'day'
        ? `<div class="picker"><button type="button" id="t-less" aria-label="Stop näher" ${setup.atr <= 0.5 ? 'disabled' : ''}>−</button><p role="status">Stop: ${dec(setup.atr, 1)} ATR</p><button type="button" id="t-more" aria-label="Stop weiter weg" ${setup.atr >= 8 ? 'disabled' : ''}>+</button></div>`
        : `<p>Stop: ${setup.side === 'long' ? 'tiefster' : 'höchster'} Schluss der letzten</p><div class="t-chips">${TREND_STOPS.map((d) => `<button type="button" data-days="${d}" aria-pressed="${setup!.days === d}" ${plan(course, setup!.side, b.c, stopOf({ ...setup!, days: d })!) ? '' : 'disabled'}>${d} Tage</button>`).join('')}</div>`;
      return `<h2>${setup.side === 'long' ? 'Long' : 'Short'} planen</h2>${choose}
        ${p ? `<div class="row"><span>Einstieg</span><b>${money(b.c)}</b></div><div class="row"><span>Stop</span><b>${money(p.stop)} (${way(p.stop)})</b></div><div class="row"><span>Ziel 1:2</span><b>${money(p.target)} (${way(p.target)})</b></div><div class="row"><span>Gebühren vom Risiko</span><b class="${p.feeR > 0.2 ? 'down' : ''}">${dec(p.feeR * 100, 0)} %</b></div>` : course === 'day' || setup.days !== null ? '<p class="down">Mit diesem Stop geht der Trade nicht.</p>' : ''}
        <button type="button" class="button main" id="t-start" ${p ? '' : 'disabled'}>Trade starten</button><button type="button" class="button" id="t-cancel">Zurück</button>`;
    }
    const left = course === 'day' ? run.i + DAY_LIMIT < bars.length : !atEnd();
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
    const from = Math.max(0, run.i + 1 - VIEW[course]), shown = bars.slice(from, run.i + 1);
    const lead = Math.max(0, from - 200), c = bars.slice(lead, run.i + 1).map((b) => b.c);
    const averages = course === 'day' ? ([20, 50] as const).map((n) => ({ name: n, values: ema(c, n).slice(from - lead) })) : [];
    const lamp = course === 'trend' ? green(lights, bars[run.i]!.t) : null;
    const state = course === 'day' ? `${clockF.format((bars[run.i]!.t + STEP.day) * 1000)} Uhr` : `Bitcoin-Ampel: <b class="${lamp ? 'up' : 'down'}">${lamp === null ? 'unbekannt' : lamp ? 'grün' : 'rot'}</b>`;
    root.innerHTML = `${head}
      <section class="card practice"><div class="t-top"><b>${esc(name)}</b><span>${state}</span></div>
        ${draw({ bars: shown, ...marks(from), averages, price: (v) => money(v), label: `${name}, ${shown.length} Kerzen, letzter Schluss ${money(bars[run.i]!.c)}` })}
        <small>Echte Kerzen von Kraken Futures. Das Datum steht nach dem Trade unter „Letzte Trades“.</small></section>
      <section class="card" id="t-panel">${panel()}</section>
      ${results()}
      <p class="fine">Kosten sind eingerechnet: ${course === 'day' ? '0,05 % beim Einstieg, 0,02 % am Ziel, 0,07 % am Stop' : '0,15 % bei Einstieg und Stop, 0,05 % am Ziel, 0,03 % Funding pro Tag angenommen'}. ${course === 'trend' ? 'Es kommen nur Coins vor, die es heute noch gibt.' : ''}</p>`;
    const on = (q: string, f: () => void) => { const e = root.querySelector<HTMLElement>(q); if (e) e.onclick = () => { f(); root.querySelector<HTMLElement>(q)?.focus({ preventScroll: true }); }; };
    on('#t-one', () => go(1));
    on('#t-many', () => go(fast.n));
    on('#t-end', () => go(Infinity));
    on('#t-close', () => { finish(byHand(course, run.trade!, bars, run.i)); save(); paint(); });
    const side = (s: Side) => () => { setup = { side: s, atr: DAY_STOP, days: null }; paint(); };
    on('#t-long', side('long'));
    on('#t-short', side('short'));
    on('#t-cancel', () => { setup = null; paint(); });
    on('#t-less', () => { setup!.atr -= 0.5; paint(); });
    on('#t-more', () => { setup!.atr += 0.5; paint(); });
    root.querySelectorAll<HTMLElement>('[data-days]').forEach((e) => { const d = Number(e.dataset.days); on(`[data-days="${d}"]`, () => { setup!.days = d; paint(); }); });
    on('#t-start', () => {
      const entry = bars[run.i]!.c, p = plan(course, setup!.side, entry, stopOf(setup!)!);
      if (!p) return;
      const t = { side: setup!.side, at: run.i, entry, stop: p.stop, target: p.target };
      run.trade = { ...t, rule: checks(course, t, bars, lights).every(([ok]) => ok) };
      setup = null; note = '';
      save(); paint();
    });
    on('#t-on', () => { run.last = null; save(); paint(); });
    on('#t-new', () => { void start(true); scrollTo(0, 0); });
    on('#t-reset', () => { if (!confirm('Alle Ergebnisse dieses Trainings löschen?')) return; saved.log = []; save(); paint(); });
  }
  void start(false);
}
