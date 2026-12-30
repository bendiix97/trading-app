// Anzeige der Chart-Schule: Übersicht, Lektionen und Übungen mit echten Kraken-Kerzen.
import { unpack } from './archive';
import { COINS, type Coin } from './coins';
import { esc, usd } from './format';
import { LESSONS, type LessonId, type TrendId } from './lessons';
import { draw, slotOf, type Marks } from './schoolChart';
import { fetchJson } from './sources';
import { readLocal, writeLocal } from './store';
import { DAY, parseTrend } from './trend';
import { candidates, dayOf, FIRST, KINDS, series, type Series, type Task } from './trendTasks';

const PRACTICE: Record<TrendId, [string, string]> = {
  'tf-regeln': ['Einstieg, Stop, Ausstieg', 'Drei Fragen zu einem Trade'],
  'tf-serie': ['Nach einer Verlustserie', 'Nimmst du den nächsten Einstieg?'],
  'tf-halten': ['Gewinner halten', 'Steigst du jetzt aus?'],
  'tf-wieder': ['Wiedereinstieg nach dem Stop', 'Am selben Tag neu einsteigen?'],
};
const KEY = 'schule-v1';
type Score = Partial<Record<TrendId, [number, number]>>; // richtig, beantwortet
function score(): Score {
  const raw = readLocal<Record<string, unknown>>(KEY, {});
  const ok = (v: unknown): v is [number, number] => Array.isArray(v) && v.length === 2 && v.every((n) => Number.isInteger(n) && n >= 0) && v[0] <= v[1];
  return Object.fromEntries((Object.keys(PRACTICE) as TrendId[]).filter((k) => ok(raw?.[k])).map((k) => [k, raw[k]]));
}
/** Entfernt den Stand der Übungen, die es nicht mehr gibt. */
export function forgetOld(): void {
  for (const k of ['training-trend-v1', 'training-day-v1', 'schule-gesehen-v1']) try { localStorage.removeItem(k); } catch { /* gesperrt: nichts zu tun */ }
  const raw = readLocal<Record<string, unknown>>(KEY, {});
  if (raw && Object.keys(raw).some((k) => !Object.hasOwn(PRACTICE, k))) writeLocal(KEY, score());
}
const back = (to: string, text: string) => `<a class="back" href="#${to}">‹ ${text}</a>`;
const ids = Object.keys(LESSONS) as LessonId[];

function overview(): string {
  const s = score();
  const row = (href: string, title: string, text: string) => `<a class="row lesson" href="#schule-${href}"><span><b>${title}</b><small>${text}</small></span>›</a>`;
  const lessons = (course?: 'trend') => ids.filter((id) => LESSONS[id].course === course).map((id) => row(id, LESSONS[id].title, LESSONS[id].short)).join('');
  const tasks = (Object.entries(PRACTICE) as [TrendId, [string, string]][]).map(([id, [t, x]]) => row(`uebung-${id}`, t, s[id] ? `${s[id][0]} von ${s[id][1]} Antworten richtig` : x)).join('');
  return `${back('mehr', 'Mehr')}
    <div class="cols"><section class="card"><h2>Trendfolge (Übung)</h2>${tasks}${lessons('trend')}<p class="fine">Übung. Backtest kein Beweis.</p></section>
    <section class="card"><h2>Charts lesen</h2>${lessons()}</section></div>`;
}
function lesson(id: LessonId): string {
  const l = LESSONS[id], group = ids.filter((x) => LESSONS[x].course === l.course), next = group[group.indexOf(id) + 1];
  return `${back('schule', 'Chart-Schule')}<h3>${l.title}</h3>
    <div class="cols"><section class="card">${l.pictures.map(draw).join('')}<small>Gezeichnetes Beispiel, keine echten Kurse</small></section>
    <div><section class="card"><ul>${l.points.map((p) => `<li>${p}</li>`).join('')}</ul></section>
    <section class="card rule"><h2>${l.course ? 'Regel' : 'Merke'}</h2><p>${l.rule}</p></section>
    ${l.practice ? `<a class="button main" href="#schule-uebung-${l.practice}">Üben: ${PRACTICE[l.practice][0]}</a>` : ''}
    ${next ? `<a class="button" href="#schule-${next}">Weiter: ${LESSONS[next].title}</a>` : ''}</div></div>`;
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
function practice(root: HTMLElement, id: TrendId): void {
  let task: Task | null = null, name = '', money = (n: number) => String(n);
  let step = 0, answer: boolean | null = null, done = false, pick: number | null = null, right = 0;
  const alive = () => root.dataset.page === `uebung-${id}`;

  async function next(): Promise<void> {
    task = null;
    root.innerHTML = `${back('schule', 'Chart-Schule')}<h3>${PRACTICE[id][0]}</h3><section class="card"><p role="status">Kerzen werden geladen …</p></section>`;
    try {
      const found = await trendFind(id, alive);
      if (!found) return;
      [task, name, money, step, answer, done, pick, right] = [found.task, found.name, found.money, 0, null, false, null, 0];
      paint();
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
    const lines = [...t.averages, ...(answer !== null || done ? s.lines ?? [] : [])];
    const chart = draw({ bars, ...marks, price: money, pick: picking ? pick : null, future: t.from + bars.length - t.cut, averages: lines.map((a) => ({ ...a, values: a.values.slice(0, bars.length) })), label: `${name}, ${bars.length} Kerzen${done ? ' mit Verlauf danach' : ''}` });
    root.innerHTML = `${back('schule', 'Chart-Schule')}<h3>${PRACTICE[id][0]}</h3>
      <div class="cols"><section class="card practice ${picking ? 'picking' : ''}"><p>${t.intro}</p>${chart}
        <small>${esc(name)}, echte Kerzen von Kraken Futures in Dollar${done ? `. Gefragt war der Tagesschluss vom ${dayOf(t.bars[t.cut - 1]!.t)}` : ''}</small>
      </section>
      <section class="card" id="s-ask">
        ${t.steps.length > 1 && !done ? `<small>Frage ${step + 1} von ${t.steps.length}</small>` : ''}
        <h2>${done ? 'Wie es weiterging' : s.ask}</h2>
        ${!done && s.rows ? `<div class="facts">${s.rows.map(([a, b]) => `<div><span>${esc(a)}</span><b>${esc(b)}</b></div>`).join('')}</div>` : ''}
        ${done ? `<p role="status">${esc(t.end)}</p>${t.steps.length > 1 ? `<p>${right} von ${t.steps.length} Fragen richtig.</p>` : ''}<button type="button" class="button main" id="s-new">Nächste Aufgabe</button>`
          : answer !== null ? `<div role="status"><p class="${answer ? 'up' : 'down'}"><b>${answer ? '✓ Richtig.' : '✗ Nicht ganz.'}</b>${!answer && s.kind === 'choice' ? ` Richtig ist: ${s.options.find(([o]) => o === s.right)![1]}.` : ''}</p><p>${esc(answer ? s.good : s.bad)}</p></div>
            ${answer ? '' : `<a class="button" href="#schule-${s.lesson}">Lektion: ${LESSONS[s.lesson].title}</a>`}<button type="button" class="button main" id="s-go">${last ? 'Zeigen, wie es weiterging' : 'Weiter'}</button>`
            : s.kind === 'choice' ? `<div class="answers">${s.options.map(([o, x]) => `<button type="button" data-answer="${o}">${x}</button>`).join('')}</div>`
              : `<div class="picker"><button type="button" id="s-left" aria-label="Eine Kerze zurück">‹</button><p role="status">${b ? `${dayOf(b.t)}<br>Schluss ${esc(money(b.c))}` : 'Tippe im Chart auf eine Kerze'}</p><button type="button" id="s-right" aria-label="Eine Kerze weiter">›</button></div><button type="button" class="button main" id="s-take" ${b ? '' : 'disabled'}>Diese Kerze</button>`}
      </section></div>`;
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
  if (Object.hasOwn(PRACTICE, exercise)) {
    if (root.dataset.page === page && root.childNodes.length) return; // anderer Tab war offen
    // Zurück aus der Lektion: Die angefangene Aufgabe ist noch da.
    if (open?.page === page) { root.dataset.page = page; root.replaceChildren(...open.nodes); return; }
    open = null;
    root.dataset.page = page;
    practice(root, exercise as TrendId);
    return;
  }
  if (root.dataset.page?.startsWith('uebung-') && Object.hasOwn(LESSONS, page)) open = { page: root.dataset.page, nodes: [...root.childNodes] };
  else if (!page) open = null;
  root.dataset.page = page;
  root.replaceChildren();
  root.innerHTML = Object.hasOwn(LESSONS, page) ? lesson(page as LessonId) : overview();
}
let open: { page: string; nodes: ChildNode[] } | null = null;
