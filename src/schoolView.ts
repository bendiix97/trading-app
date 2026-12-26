// Anzeige der Chart-Schule: Übersicht, Lektionen und Übungen mit echten Kraken-Kerzen.
import { readPiece, unpack, type Piece } from './archive';
import { COINS, type Coin } from './coins';
import { esc, moneyIn, usd } from './format';
import { PAGE, TITLE, training, trainingLine } from './trainingView';
import { LESSONS, type LessonId, type PracticeId, type TrendId } from './lessons';
import { rangeTask, tradeTask, trendTask, PRACTICE_FEES, WANTS, type Task } from './practice';
import { draw, slotOf, type Marks } from './schoolChart';
import { HOUR } from './signals';
import { fetchJson } from './sources';
import { readLocal, writeLocal } from './store';
import { DAY, parseTrend } from './trend';
import { candidates, dayOf, FIRST, KINDS, series, type Series } from './trendTasks';

const PRACTICE: Record<PracticeId, [string, string]> = {
  trend: ['Marktphase erkennen', 'Aufwärts, abwärts, seitwärts oder unklar?'],
  trade: ['Trade planen', 'Bestätigung, Stop, Ziel und Platz prüfen'],
  range: ['Range handeln', 'Rand oder Mitte, Stop und Ziel'],
  'tf-regeln': ['Einstieg, Stop, Ausstieg', 'Drei Fragen zu einem Trade'],
  'tf-serie': ['Nach einer Verlustserie', 'Nimmst du den nächsten Einstieg?'],
  'tf-halten': ['Gewinner halten', 'Steigst du jetzt aus?'],
  'tf-wieder': ['Wiedereinstieg nach dem Stop', 'Am selben Tag neu einsteigen?'],
};
const isTrend = (id: PracticeId): id is TrendId => id.startsWith('tf-');
const KEY = 'schule-v1';
const stamp = new Intl.DateTimeFormat('de-DE', { timeZone: 'Europe/Berlin', day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
type Score = Partial<Record<PracticeId, [number, number]>>; // richtig, beantwortet
function score(): Score {
  const raw = readLocal<Record<string, unknown>>(KEY, {});
  const ok = (v: unknown): v is [number, number] => Array.isArray(v) && v.length === 2 && v.every((n) => Number.isInteger(n) && n >= 0) && v[0] <= v[1];
  return Object.fromEntries((Object.keys(PRACTICE) as PracticeId[]).filter((k) => ok(raw?.[k])).map((k) => [k, raw[k]]));
}
const back = (to: string, text: string) => `<a class="back" href="#${to}">‹ ${text}</a>`;
const ids = Object.keys(LESSONS) as LessonId[];

function overview(): string {
  const s = score();
  const row = (href: string, title: string, text: string) => `<a class="row lesson" href="#schule-${href}"><span><b>${title}</b><small>${text}</small></span>›</a>`;
  const lessons = (course: 'day' | 'trend' | undefined) => ids.filter((id) => LESSONS[id].course === course).map((id) => row(id, LESSONS[id].title, LESSONS[id].short)).join('');
  const tasks = (trend: boolean) => (Object.entries(PRACTICE) as [PracticeId, [string, string]][]).filter(([id]) => isTrend(id) === trend).map(([id, [t, x]]) => row(`uebung-${id}`, t, s[id] ? `${s[id][0]} von ${s[id][1]} Antworten richtig` : x)).join('');
  return `${back('mehr', 'Mehr')}
    <section class="card"><h2>Trendfolge (Übung)</h2>${tasks(true)}${lessons('trend')}<p class="fine">Übung. Backtest kein Beweis.</p></section>
    <section class="card"><h2>${TITLE}</h2>${row(PAGE, 'Training starten', trainingLine())}${lessons('day')}</section>
    <section class="card"><h2>Üben mit echten Kerzen</h2>${tasks(false)}</section>
    <section class="card"><h2>Lektionen</h2>${lessons(undefined)}</section>`;
}
function lesson(id: LessonId): string {
  const l = LESSONS[id], group = ids.filter((x) => LESSONS[x].course === l.course), next = group[group.indexOf(id) + 1];
  return `${back('schule', 'Chart-Schule')}<h3>${l.title}</h3>
    <section class="card">${l.pictures.map(draw).join('')}<small>Gezeichnetes Beispiel, keine echten Kurse</small></section>
    <section class="card"><ul>${l.points.map((p) => `<li>${p}</li>`).join('')}</ul></section>
    <section class="card rule"><h2>Regel</h2><p>${l.rule}</p></section>
    ${l.practice ? `<a class="button main" href="#schule-uebung-${l.practice}">Üben: ${PRACTICE[l.practice][0]}</a>` : ''}
    ${l.course === 'day' && !next ? `<a class="button main" href="#schule-${PAGE}">Training starten</a>` : ''}
    ${next ? `<a class="button" href="#schule-${next}">Weiter: ${LESSONS[next].title}</a>` : ''}`;
}

// ---- Archiv ----
const pieces = new Map<string, Piece>();
async function file(name: string): Promise<unknown> {
  const r = await fetch(`./kerzen/${name}.json`, { signal: AbortSignal.timeout(12_000) });
  if (!r.ok) throw new Error(`Status ${r.status}`);
  return r.json();
}
let index: Partial<Record<Coin, number>> | null = null;
async function piece(coin: Coin, n: number): Promise<Piece> {
  const key = `${coin}-${n}`, p = pieces.get(key) ?? readPiece(await file(key));
  if (pieces.size > 8) pieces.clear();
  pieces.set(key, p);
  return p;
}
// Schon gezeigte Stellen, damit immer neue kommen. Je Coin die Stunde seit 1970.
const SEEN = 'schule-gesehen-v1';
type Seen = Record<string, number[]>;
function seenOf(id: PracticeId, coin: Coin): number[] {
  const list = readLocal<Seen>(SEEN, {})?.[`${id}-${coin}`];
  return Array.isArray(list) ? list.filter(Number.isInteger).map((h) => h * HOUR) : [];
}
function remember(id: PracticeId, coin: Coin, t: number): void {
  const all = readLocal<Seen>(SEEN, {}) ?? {}, key = `${id}-${coin}`;
  writeLocal(SEEN, { ...all, [key]: [...(Array.isArray(all[key]) ? all[key] : []), t / HOUR] });
}
function forget(id: PracticeId): void {
  writeLocal(SEEN, Object.fromEntries(Object.entries(readLocal<Seen>(SEEN, {}) ?? {}).filter(([k]) => !k.startsWith(`${id}-`))));
}
// ---- Trendfolge: Tageskerzen ----
const TREND_SEEN = 'schule-trend-v1';
const rows = new Map<string, Promise<{ s: Series; digits: number }>>();
/** Bitcoin, Ethereum und Solana aus der Datei von „Lage“, die anderen aus dem festen Archiv. Fehlschläge werden nicht gemerkt. */
function dailySeries(key: string, name: string): Promise<{ s: Series; digits: number }> {
  let p = rows.get(key);
  if (!p) {
    p = Object.hasOwn(COINS, key) ? fetchJson('./data/trend.json').then((j) => ({ s: series(key, name, parseTrend(j).coins[key as Coin]), digits: COINS[key as Coin].perpDigits }))
      : fetchJson(`./training/trend-${key}.json`).then((j) => { const { bars, digits } = unpack(j, DAY); return { s: series(key, name, bars), digits }; });
    p.catch(() => rows.delete(key));
    if (rows.size > 12) rows.clear();
    rows.set(key, p);
  }
  return p;
}
type Found = { task: Task; name: string; money: (n: number) => string };
async function trendFind(id: TrendId, alive: () => boolean): Promise<Found | null> {
  const main = (Object.keys(COINS) as Coin[]).map((c): [string, string] => [c, COINS[c].name]);
  const mixed = <T>(list: T[]) => list.map((x) => [Math.random(), x] as const).sort((a, b) => a[0] - b[0]).map(([, x]) => x);
  // Serien und Gewinner nur aus dem Backtest (drei Coins), der Rest auch mit den anderen
  const others = id === 'tf-serie' || id === 'tf-halten' ? [] : Object.entries(((await fetchJson('./training/index.json')) as { trend: Record<string, string> }).trend);
  const raw = readLocal<Record<string, unknown>>(TREND_SEEN, {}) ?? {}, seen = new Set(Array.isArray(raw[id]) ? raw[id] as string[] : []), kind = anyOf(KINDS[id]);
  const all = Math.random() < 0.5 ? [...mixed(main), ...mixed(others)] : mixed([...main, ...others]), first = id === 'tf-wieder' && !seen.has(FIRST);
  for (const [list, strict] of [[first ? main.slice(0, 1) : [], false], [all.slice(0, 8), true], [all, false]] as const) for (const [key, name] of list) {
    const { s, digits } = await dailySeries(key, name);
    if (!alive()) return null;
    const fits = candidates(id, s).filter((c) => !seen.has(c.key) && (!strict || c.kind === kind) && (!first || c.key === FIRST));
    if (!fits.length) continue;
    const c = anyOf(fits), money = (n: number) => usd(n, digits);
    writeLocal(TREND_SEEN, { ...raw, [id]: [...seen, c.key].slice(-2000) });
    return { task: c.make(money, Math.random), name, money };
  }
  if (!seen.size) throw new Error('Keine Aufgabe gefunden');
  writeLocal(TREND_SEEN, { ...raw, [id]: [] }); // alles gezeigt: von vorn
  return trendFind(id, alive);
}
const anyOf = <T>(list: readonly T[]): T => list[Math.floor(Math.random() * list.length)]!;

/** Eine Übung läuft, solange ihre Seite offen ist. */
function practice(root: HTMLElement, id: PracticeId): void {
  let task: Task | null = null, name = '', money = (n: number) => String(n);
  let step = 0, answer: boolean | null = null, done = false, pick: number | null = null, right = 0;
  const alive = () => root.dataset.page === `uebung-${id}`;

  async function next(): Promise<void> {
    task = null;
    root.innerHTML = `${back('schule', 'Chart-Schule')}<h3>${PRACTICE[id][0]}</h3><section class="card"><p role="status">Kerzen werden geladen …</p></section>`;
    try {
      if (isTrend(id)) {
        const found = await trendFind(id, alive);
        if (!found) return;
        [task, name, money, step, answer, done, pick, right] = [found.task, found.name, found.money, 0, null, false, null, 0];
        return paint();
      }
      index ??= (await file('index')) as Partial<Record<Coin, number>>;
      const all = (Object.keys(COINS) as Coin[]).flatMap((c) => Array.from({ length: index![c] ?? 0 }, (_, n) => ({ c, n, sort: Math.random() }))).sort((a, b) => a.sort - b.sort);
      const want = { trend: anyOf(WANTS.trend), trade: anyOf(WANTS.trade), range: anyOf(WANTS.range) };
      // Erst in 8 zufälligen Abschnitten die gesuchte Art, danach überall irgendeine neue Stelle
      for (const [tries, strict] of [[all.slice(0, 8), true], [all, false]] as const) for (const { c, n } of tries) {
        const { h1, h4, digits } = await piece(c, n);
        if (!alive()) return;
        const m = (x: number) => moneyIn('usd')(x, digits), known = seenOf(id, c), r = Math.random;
        const t = id === 'trend' ? trendTask(h4, m, r, known, strict ? want.trend : null) : id === 'range' ? rangeTask(h4, m, r, known, strict ? want.range : null) : tradeTask(h1, h4, PRACTICE_FEES, digits, m, r, known, strict ? want.trade : null);
        if (!t) continue;
        remember(id, c, t.bars[t.cut - 1]!.t);
        [task, name, money, step, answer, done, pick, right] = [t, COINS[c].name, m, 0, null, false, null, 0];
        return paint();
      }
      forget(id); // alles gezeigt: von vorn
      return void next();
    } catch (e) {
      console.warn('Chart-Schule', e);
      if (!alive()) return;
      root.innerHTML = `${back('schule', 'Chart-Schule')}<h3>${PRACTICE[id][0]}</h3><section class="card warn"><b>Die Kerzen konnten nicht geladen werden.</b><p>Prüf deine Verbindung. Ohne echte Kerzen gibt es keine Übung.</p><button type="button" class="button" id="s-again">Noch einmal versuchen</button></section>`;
      root.querySelector<HTMLElement>('#s-again')!.onclick = () => void next();
    }
  }

  const shownBars = () => task!.bars.slice(task!.from, done ? task!.until : task!.steps[step]!.until ?? task!.cut);
  function choose(i: number): void { pick = Math.max(0, Math.min(shownBars().length - 1, i)); paint(); }
  /** Der Finger ist ungenau: Beim Antippen zählt die äußerste Kerze in der Nähe. Mit den Pfeilen geht es einzeln. */
  function tap(i: number, low: boolean): void {
    const bars = shownBars();
    let best = i;
    for (let j = Math.max(0, i - 2); j <= Math.min(bars.length - 1, i + 2); j++) if (low ? bars[j]!.l < bars[best]!.l : bars[j]!.h > bars[best]!.h) best = j;
    choose(best);
  }
  function reply(ok: boolean): void {
    answer = ok;
    if (ok) right++;
    const all = score(), [a, b] = all[id] ?? [0, 0];
    writeLocal(KEY, { ...all, [id]: [a + Number(ok), b + 1] });
    paint();
  }

  function paint(): void {
    const t = task!, s = t.steps[step]!, last = step === t.steps.length - 1, bars = shownBars();
    const marks: Marks = answer !== null || done ? s.after : s.before ? s.before : step ? { ...t.steps[step - 1]!.after, points: [] } : {};
    const picking = s.kind === 'pick' && answer === null && !done, b = pick === null ? null : bars[pick];
    const day = (i: number) => (t.frame === 24 ? `Tagesschluss vom ${dayOf(t.bars[i]!.t)}` : `Stand vom ${stamp.format((t.bars[i]!.t + t.frame * HOUR) * 1000)} Uhr`);
    const lines = [...t.averages, ...(answer !== null || done ? s.lines ?? [] : [])];
    const chart = draw({ bars, ...marks, price: money, pick: picking ? pick : null, future: t.from + bars.length - t.cut, averages: lines.map((a) => ({ ...a, values: a.values.slice(0, bars.length) })), label: `${name}, ${bars.length} Kerzen${done ? ' mit Verlauf danach' : ''}` });
    root.innerHTML = `${back('schule', 'Chart-Schule')}<h3>${PRACTICE[id][0]}</h3>
      <section class="card practice ${picking ? 'picking' : ''}"><p>${t.intro}</p>${chart}
        <small>${esc(name)}, echte Kerzen von Kraken Futures in Dollar${done ? `. Gefragt war der ${day(t.cut - 1)}` : t.frame === 24 ? '' : ', Datum nach der Antwort'}</small>
      </section>
      <section class="card" id="s-ask">
        ${t.steps.length > 1 && !done ? `<small>Frage ${step + 1} von ${t.steps.length}</small>` : ''}
        <h2>${done ? 'Wie es weiterging' : s.ask}</h2>
        ${!done && s.rows ? `<div class="facts">${s.rows.map(([a, b]) => `<div><span>${esc(a)}</span><b>${esc(b)}</b></div>`).join('')}</div>` : ''}
        ${done ? `<p role="status">${esc(t.end)}</p>${t.steps.length > 1 ? `<p>${right} von ${t.steps.length} Fragen richtig.</p>` : ''}<button type="button" class="button main" id="s-new">Nächste Aufgabe</button>`
          : answer !== null ? `<div role="status"><p class="${answer ? 'up' : 'down'}"><b>${answer ? '✓ Richtig.' : '✗ Nicht ganz.'}</b>${!answer && s.kind === 'choice' ? ` Richtig ist: ${s.options.find(([o]) => o === s.right)![1]}.` : ''}</p><p>${esc(answer ? s.good : s.bad)}</p></div>
            ${answer ? '' : `<a class="button" href="#schule-${s.lesson}">Lektion: ${LESSONS[s.lesson].title}</a>`}<button type="button" class="button main" id="s-go">${last ? 'Zeigen, wie es weiterging' : 'Weiter'}</button>`
            : s.kind === 'choice' ? `<div class="answers">${s.options.map(([o, x]) => `<button type="button" data-answer="${o}">${x}</button>`).join('')}</div>`
              : `<div class="picker"><button type="button" id="s-left" aria-label="Eine Kerze zurück">‹</button><p role="status">${b ? `${t.frame === 24 ? `${dayOf(b.t)}<br>Schluss ${esc(money(b.c))}` : `${s.low ? 'Tief' : 'Hoch'} ${esc(money(s.low ? b.l : b.h))}`}` : 'Tippe im Chart auf eine Kerze'}</p><button type="button" id="s-right" aria-label="Eine Kerze weiter">›</button></div><button type="button" class="button main" id="s-take" ${b ? '' : 'disabled'}>Diese Kerze</button>`}
      </section>`;
    const on = (q: string, f: () => void) => { const e = root.querySelector<HTMLElement>(q); if (e) e.onclick = f; };
    root.querySelectorAll<HTMLElement>('[data-answer]').forEach((x) => { x.onclick = () => reply(s.kind === 'choice' && x.dataset.answer === s.right); });
    if (picking) {
      root.querySelector<SVGElement>('.s-chart')!.onclick = (e) => { const r = (e.currentTarget as Element).getBoundingClientRect(); tap(slotOf(e.clientX - r.left, r.width, bars.length, true), s.low); };
      const move = (d: number, q: string) => on(q, () => { choose((pick ?? bars.length) + (pick === null ? -1 : d)); root.querySelector<HTMLElement>(q)?.focus({ preventScroll: true }); });
      move(-1, '#s-left');
      move(1, '#s-right');
      on('#s-take', () => reply(s.ok(pick!)));
    }
    on('#s-go', () => { if (last) done = true; else { step++; pick = null; } answer = null; paint(); });
    on('#s-new', () => { void next(); scrollTo(0, 0); });
  }
  void next();
}

/** page: leer für die Übersicht, sonst eine Lektion oder „uebung-…“. */
export function showSchool(root: HTMLElement, page: string): void {
  const exercise = page.startsWith('uebung-') ? page.slice(7) : '';
  if (page === PAGE) {
    if (root.dataset.page === page && root.childNodes.length) return;
    open = null;
    root.dataset.page = page;
    training(root);
    return;
  }
  if (Object.hasOwn(PRACTICE, exercise)) {
    if (root.dataset.page === page && root.childNodes.length) return; // anderer Tab war offen
    // Zurück aus der Lektion: Die angefangene Aufgabe ist noch da.
    if (open?.page === page) { root.dataset.page = page; root.replaceChildren(...open.nodes); return; }
    open = null;
    root.dataset.page = page;
    practice(root, exercise as PracticeId);
    return;
  }
  if (root.dataset.page?.startsWith('uebung-') && Object.hasOwn(LESSONS, page)) open = { page: root.dataset.page, nodes: [...root.childNodes] };
  else if (!page) open = null;
  root.dataset.page = page;
  root.replaceChildren();
  root.innerHTML = Object.hasOwn(LESSONS, page) ? lesson(page as LessonId) : overview();
}
let open: { page: string; nodes: ChildNode[] } | null = null;
