// Footprint unter dem 15-Minuten-Chart von Bitcoin: Abruf der Trades und Anzeige. Rechenregeln in footprint.ts.
import { pairOf, type Currency } from './coins';
import { addTrades, firstCandle, parseTrades, SHOWN, table, type Cells } from './footprint';
import { age, clock, DASH, dec } from './format';
import { fetchJson } from './sources';

const EVERY = 5000, OLD = 30_000, FULL = 1000; // FULL: So viele Trades liefert Kraken höchstens je Abruf
const time = new Intl.DateTimeFormat('de-DE', { timeZone: 'Europe/Berlin', hour: '2-digit', minute: '2-digit' });
const sign = (n: number) => { const t = dec(Math.abs(n), 1); return t === '0,0' ? t : (n > 0 ? '+' : '−') + t; };
const money = (cur: Currency) => (cur === 'usd' ? '$' : '€');

/** Lädt einmal sofort, danach nur, solange die Karte zu sehen ist. Gibt eine Funktion zum Beenden zurück. */
export function openFootprint(card: HTMLElement, cur: Currency, futures: boolean, onStep: (step: number) => void): () => void {
  const pair = pairOf('btc', cur);
  let cells: Cells = new Map(), lastId = 0, since = '', at: number | null = null, closed = false, busy = false, failed = false, seen = false, tried = 0;
  const body = card.querySelector<HTMLElement>('#foot-body')!;

  async function load(): Promise<void> {
    if (busy || closed) return;
    busy = true;
    tried = Date.now();
    try {
      const from = firstCandle(tried);
      if (!since || Number(since) / 1e6 < from) { cells = new Map(); lastId = 0; at = null; since = String(BigInt(from) * 1_000_000n - 1n); }
      for (let more = true; more;) {
        const url = `https://api.kraken.com/0/public/Trades?pair=${pair.query}&count=${FULL}&since=${since}`;
        const r = parseTrades(await fetchJson(url));
        if (closed) return;
        lastId = addTrades(cells, r.trades, lastId, from);
        more = r.trades.length >= FULL && r.last !== since;
        since = r.last;
        if (more) await new Promise((ok) => setTimeout(ok, 300)); // Kraken bremst zu schnelle Abrufe
      }
      for (const k of cells.keys()) if (k < from) cells.delete(k);
      at = tried;
      failed = false;
    } catch (e) {
      console.warn('Footprint', e);
      failed = true;
    }
    busy = false;
    paint();
  }
  /** Gezeigt wird erst, wenn alle Trades seit Beginn der ersten Kerze da sind. */
  function paint(): void {
    if (closed) return;
    const now = Date.now();
    if (at === null || at < firstCandle(now)) { body.innerHTML = `<p>${failed ? `${DASH} Kraken ist gerade nicht erreichbar.` : 'Lädt …'}</p>`; return; }
    if (busy) return; // mitten im Nachladen sind die Summen unvollständig
    const t = table(cells, at), old = now - at > OLD;
    onStep(t.step);
    const cell = (c: [number, number] | undefined, top: boolean) => {
      if (!c) return '<span></span>';
      const [sold, bought] = [dec(c[0], 1), dec(c[1], 1)], more = sold === bought ? '' : c[0] > c[1] ? 's' : 'b';
      return `<span class="c${top ? ' top' : ''}"><b class="${more === 's' ? 'down' : ''}">${sold}</b><b class="${more === 'b' ? 'up' : ''}">${bought}</b></span>`;
    };
    body.innerHTML = `<div class="f-row head"><span></span>${t.columns.map((c, i) => `<b>${time.format(c.start)}${i === SHOWN - 1 ? ' <small>läuft</small>' : ''}</b>`).join('')}</div>
      ${t.levels.map((l) => `<div class="f-row"><small>${dec(l, 0)}</small>${t.columns.map((c) => cell(c.cells.get(l), c.top === l)).join('')}</div>`).join('') || '<p>Keine Trades in dieser Zeit.</p>'}
      <div class="f-row sum"><small>Delta</small>${t.columns.map((c) => `<b class="${sign(c.delta).startsWith('+') ? 'up' : sign(c.delta).startsWith('−') ? 'down' : ''}">${sign(c.delta)}</b>`).join('')}</div>
      <p class="fine${old ? ' warnt' : ''}">In BTC. ${futures ? 'Spotmarkt, nicht Futures: ' : ''}Kraken ${pair.label}, ${old ? `veraltet, Stand ${clock(at, now)}` : age(at, now)}</p>`;
  }
  const watch = new IntersectionObserver((list) => { seen = list.at(-1)!.isIntersecting; if (seen) void load(); });
  watch.observe(card);
  const timer = setInterval(() => { if (seen && Date.now() - tried >= EVERY) void load(); else paint(); }, 1000);
  body.innerHTML = '<p>Lädt …</p>';
  void load();
  return () => { closed = true; clearInterval(timer); watch.disconnect(); };
}

/** Erklärung hinter dem „?“. Die Zahlen darin sind Beispiele. */
export function footprintHelp(step: number, cur: Currency, futures: boolean): string {
  const from = 50_000, line = (left: string, text: string) => `${left}<p>${text}</p>`;
  return `<p>Der Footprint zeigt, bei welchem Preis in einer Kerze wie viel gehandelt wurde. Die Zahlen hier sind Beispiele.</p><div class="f-help">
    ${line('<b>11:15</b>', 'Eine Spalte ist eine Kerze. Die Uhrzeit ist ihr Beginn.')}
    ${line(`<b>${dec(from, 0)}</b>`, `Eine Zeile ist eine Preisstufe, hier von ${dec(from, 0)} bis ${dec(from + step, 0)} ${money(cur)}. Bei großen Bewegungen werden die Stufen größer.`)}
    ${line('<span class="c"><b class="down">6,2</b><b>4,7</b></span>', 'Links: aktiv verkauft, 6,2 BTC. Rechts: aktiv gekauft, 4,7 BTC. Farbig ist die größere Seite.')}
    ${line('<span class="c top"><b>3,9</b><b class="up">15,6</b></span>', 'Mit Rahmen: Hier wurde in dieser Kerze am meisten gehandelt.')}
    ${line('<b class="up">+17,8</b>', 'Delta: gekauft minus verkauft. Plus heißt, es wurde mehr aktiv gekauft, minus heißt, mehr aktiv verkauft.')}</div>
    <p><b>Aktiv</b> heißt: Jemand wollte sofort handeln und nahm den vorhandenen Preis. Zu jedem Kauf gehört immer auch ein Verkäufer.</p>
    ${futures ? '<p>Die Kerzen oben sind Futures, der Footprint ist vom Spotmarkt. Die Preise liegen meist nur wenige Dollar auseinander, die Mengen sind verschieden.</p>' : ''}
    <p class="fine">Der Footprint zeigt, was war. Er sagt nicht, wohin der Kurs geht.</p>`;
}
