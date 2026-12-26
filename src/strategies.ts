// Die Strategien aus dem Training, live geprüft. Regeln kommen aus training.ts. Kein Zugriff auf Netz oder Anzeige.
import type { Side } from './calc';
import { dec } from './format';
import type { Bar, Condition, Confirm } from './signals';
import { atrAt, closes, DAY_STOP, usRange } from './training';

export type StrategyId = 'us' | 'trend';
export interface Live { verdict: 'ready' | 'wait'; text: string; side: Side | null; met: number; conditions: Condition[]; entry: number; stop: number | null; show: Confirm | null } // show: Ausbruchskerze für den Chart
type Money = (n: number) => string;
const berlin = new Intl.DateTimeFormat('de-DE', { timeZone: 'Europe/Berlin', hour: '2-digit', minute: '2-digit' });
const clock = (t: number) => `${berlin.format(t * 1000)} Uhr`;
const count = (list: Condition[]) => list.filter((c) => c.state === 'yes').length;

/** Ausbruch zum US-Start. bars: nur geschlossene 15-Minuten-Kerzen. news: ist die Kalender-Ampel grün? null = unbekannt. */
export function usStart(bars: Bar[], news: boolean | null, m: Money): Live {
  const i = bars.length - 1, last = bars[i]!, day = last.t - (last.t % 86400), start = day + 13.5 * 3600, end = start + 3600;
  const u = usRange(bars, i), conditions: Condition[] = [];
  const add = (id: Condition['id'], state: Condition['state'], title: string, value: string, hint = '') => void conditions.push({ id, state, title, value, hint });
  let side: Side | null = null, stop: number | null = null, show: Confirm | null = null, text = '';
  if (!u) {
    const running = last.t + 900 > start;
    text = running ? `Die US-Spanne läuft noch bis ${clock(end)}.` : `Die US-Spanne beginnt um ${clock(start)}.`;
    add('range', 'no', 'US-Spanne fertig', `Gemessen wird von ${clock(start)} bis ${clock(end)}.`, `Um ${clock(end)}`);
    add('breakout', 'unknown', 'Schluss außerhalb der Spanne', 'Wird erst geprüft, wenn die Spanne fertig ist.');
  } else {
    add('range', 'yes', 'US-Spanne fertig', `Von ${clock(start)} bis ${clock(end)}: Hoch ${m(u.high)}, Tief ${m(u.low)}.`);
    const after = bars.slice(u.from + 4), first = (s: Side) => after.find((b) => (s === 'long' ? b.c > u.high : b.c < u.low));
    side = u.signal;
    const gone = (['long', 'short'] as const).filter((s) => s !== side && first(s)), open = (['long', 'short'] as const).filter((s) => !first(s));
    const past = gone.map((s) => `${s === 'long' ? 'nach oben' : 'nach unten'} um ${clock(first(s)!.t + 900)}`).join(' und ');
    const need = open.map((s) => (s === 'long' ? `über ${m(u.high)}` : `unter ${m(u.low)}`)).join(' oder ');
    const latest = (['long', 'short'] as const).map((s) => ({ s, b: first(s) })).filter((x) => x.b).sort((a, b) => b.b!.t - a.b!.t)[0];
    if (latest) show = { t: latest.b!.t, level: latest.s === 'long' ? u.high : u.low, side: latest.s };
    if (side) {
      stop = last.c - (side === 'long' ? 1 : -1) * DAY_STOP * atrAt(bars, i);
      text = `Um ${clock(last.t + 900)} schloss der Kurs zum ersten Mal ${side === 'long' ? 'über' : 'unter'} der US-Spanne.`;
    } else if (!gone.length) text = 'Noch kein Ausbruch aus der US-Spanne.';
    else text = `Der Ausbruch ${past} ist vorbei.${open.length ? '' : ' Weiter geht es morgen.'}`;
    add('breakout', side ? 'yes' : 'no', 'Schluss außerhalb der Spanne', `Letzter Schluss: ${m(last.c)}. Hoch ${m(u.high)}, Tief ${m(u.low)}. Es zählt je Richtung nur der erste Schluss am Tag.`, side || !need ? '' : `Nötig: Schluss ${need}`);
  }
  add('news', news === null ? 'unknown' : news ? 'yes' : 'no', 'Kein großer Termin nah', news === null ? 'Die Termine sind gerade nicht aktuell. Prüf sie selbst.' : news ? 'Kein großer Termin in den nächsten 2 Stunden oder in der letzten Stunde.' : 'Ein großer Termin ist nah. Danach eine Stunde Pause.');
  const met = count(conditions);
  return { verdict: met === conditions.length ? 'ready' : 'wait', text, side, met, conditions, entry: last.c, stop, show };
}

/** Trendfolge 1:2. Beide Reihen: nur geschlossene Tageskerzen in Dollar. null: zu wenig Kerzen oder verschiedene Tage. */
export function trendFollow(btc: Bar[], bars: Bar[], m: Money, btcMoney: Money): Live | null {
  if (btc.length < 200 || bars.length < 56 || btc.at(-1)!.t !== bars.at(-1)!.t) return null;
  const i = bars.length - 1, c = bars[i]!.c, high = closes(bars, i, 55).high, b = btc.at(-1)!.c, mean = btc.slice(-200).reduce((s, x) => s + x.c, 0) / 200;
  const green = b > mean, out = c > high, pct = (a: number, z: number) => `${dec((a / z - 1) * 100, 1)} %`;
  const conditions: Condition[] = [
    { id: 'lights', state: green ? 'yes' : 'no', title: 'Bitcoin-Ampel ist grün', value: `Bitcoin schloss bei ${btcMoney(b)}. Der Durchschnitt der letzten 200 Tage liegt bei ${btcMoney(mean)}.`, hint: green ? '' : `Bitcoin fehlen ${pct(mean, b)}` },
    { id: 'breakout', state: out ? 'yes' : 'no', title: 'Tagesschluss über dem 55-Tage-Hoch', value: `Letzter Tagesschluss: ${m(c)}. Höchster Schluss der 55 Tage davor: ${m(high)}.`, hint: out ? '' : `Nötig: Schluss über ${m(high)}, es fehlen ${pct(high, c)}` },
  ];
  const met = count(conditions), ready = met === 2;
  return { verdict: ready ? 'ready' : 'wait', text: ready ? 'Ampel und Ausbruch passen.' : green ? 'Noch kein Ausbruch.' : 'Bei roter Ampel gibt es keinen neuen Trade.', side: 'long', met, conditions, entry: c, stop: closes(bars, i, 20).low, show: null };
}
