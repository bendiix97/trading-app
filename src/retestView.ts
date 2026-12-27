// Bereich „Retest-Tests“ im Journal: Anzeige und Messung. Regeln in retest.ts.
import { age, clock, dec, esc, usd } from './format';
import { berlinDay } from './journal';
import { journal } from './journalStore';
import { formName } from './linien';
import { dayEnd, depth, measure, parseBars, refOf, summary, waits, type Retest, type Summary } from './retest';
import { fetchJson } from './sources';

const EVERY = 5 * 60_000, m = (n: number) => usd(n, 0), line = (t: { side: Retest['side'] }) => (t.side === 'long' ? 'VAH' : 'VAL');
let tried = 0, busy = false, failed = false, checked: number | null = null, first = 0;

/** Misst alle offenen Tests neu. done erfährt, ob sich etwas geändert hat. */
export async function watchRetests(done: (changed: boolean) => void): Promise<void> {
  if (busy || !journal.tests.some((t) => waits(t) && !gone(t)) || (Date.now() - tried < EVERY && !journal.tests.some((t) => t.createdAt > tried))) return;
  busy = true;
  tried = Date.now();
  let changed = false;
  try {
    const file = parseBars(await fetchJson('./data/pbd-14.json'));
    [checked, first, failed] = [file.checked, file.bars[0]?.timestamp ?? 0, false];
    for (const t of journal.tests.filter(waits)) {
      const result = measure(t, file.bars, file.checked);
      if (!result || (t.result && result.until < t.result.until && !result.done) || JSON.stringify(result) === JSON.stringify(t.result)) continue;
      changed = journal.trackTest({ ...t, result, updatedAt: Date.now() }) || changed;
    }
  } catch (e) { console.warn('Retest-Tests', e); changed ||= !failed; failed = true; } finally { busy = false; }
  done(changed);
}
/** Die Kerzen dieses Tages hält GitHub nicht mehr bereit. */
const gone = (t: Retest) => first > t.at;

const amount = (d: number, ref: number) => `${m(Math.abs(d))} (${dec((Math.abs(d) / ref) * 100)} %)`;
function where(t: { side: Retest['side'] }, d: number): string {
  return (d >= 0) === (t.side === 'long') ? 'unter' : 'über';
}
function resultHtml(t: Retest, now: number): string {
  const r = t.result, at = (x: number) => clock(x, t.at), long = t.side === 'long', ref = refOf(t), d = depth(t);
  if (!r) return `<p>${gone(t) ? 'Nicht gemessen: Die Kerzen dieses Tages gibt es nicht mehr.' : failed ? 'Die Kerzen sind gerade nicht erreichbar. Die App versucht es weiter.' : 'Wartet auf die nächsten fertigen Kerzen.'}</p>`;
  const out: string[] = [];
  if (r.filled === null) out.push(`Einstieg ${r.done ? 'an diesem Tag nicht erreicht.' : 'noch nicht erreicht.'}`);
  else {
    out.push(`Einstieg erreicht in der Kerze um ${at(r.filled)}.`);
    out.push(d === null ? 'Danach gibt es noch keine fertige Kerze.'
      : `${long ? 'Tiefster' : 'Höchster'} Kurs danach: ${m(r.deep!.price)} um ${at(r.deep!.at)}. <b>${amount(d, ref)} ${where(t, d)} dem ${line(t)}${d < 0 ? ', nicht berührt' : ''}.</b>`);
    if (r.unsure) out.push('Schon in der Einstiegskerze wurde Stop oder Ziel berührt. Ob vor oder nach dem Einstieg, ist nicht bekannt.');
    out.push(!r.hit ? `Stop und Ziel ${r.done ? '' : 'bisher '}nicht erreicht.` : r.hit.how === 'both' ? `Stop und Ziel in derselben Kerze um ${at(r.hit.at)}, Reihenfolge nicht bekannt.`
      : r.hit.how === 'target' ? `Ziel zuerst erreicht um ${at(r.hit.at)}.` : `Stop zuerst erreicht um ${at(r.hit.at)}.${r.later !== null ? ` Das Ziel kam danach doch noch um ${at(r.later)}.` : r.done ? ' Das Ziel kam danach nicht mehr.' : ''}`);
  }
  return `${out.map((x) => `<p>${x}</p>`).join('')}${r.missing ? `<p class="warnt">Unvollständig: ${r.missing === 1 ? '1 Kerze fehlt' : `${r.missing} Kerzen fehlen`}.</p>` : ''}
    <small>Gemessen bis ${clock(r.until, now)}${r.done ? '' : `, läuft bis zum Ziel, längstens bis ${clock(dayEnd(t), now)}`}.</small>`;
}
function card(t: Retest, now: number): string {
  const state = t.result?.missing ? 'unvollständig' : t.result?.done ? '' : t.result || !gone(t) ? 'läuft' : 'nicht gemessen';
  return `<div class="retest" data-test="${t.id}"><h3>${berlinDay(t.at).split('-').reverse().join('.')}, ${t.side === 'long' ? 'Long ↗' : 'Short ↘'}<span class="spacer"></span>${state ? `<span class="badge">${state}</span>` : ''}</h3>
    <div class="levels"><div><small>Einstieg</small>${m(t.entry)}</div><div><small>Stop</small>${m(t.stop)}</div><div><small>Ziel</small>${m(t.target)}</div></div>
    ${resultHtml(t, now)}
    <small>VAH ${m(t.vah)}, POC ${m(t.poc)}, VAL ${m(t.val)}, ${formName(t.form)}. Markiert ab ${clock(t.at, t.at)}${t.late ? ', <b>nachträglich</b> eingetragen' : ''}.</small>
    <label class="field"><span>Notiz</span><textarea data-note rows="1" maxlength="300">${esc(t.note)}</textarea></label>
    <div class="actions"><button type="button" data-act="delete-test">Löschen</button></div></div>`;
}
function sumHtml(s: Summary): string {
  const name = line(s), row = (label: string, help: string, d: number) => `<div class="row"><div><b>${label}</b><small>${help}</small></div><strong>${d < 0 ? `${m(-d)} davor` : m(d)}</strong></div>`;
  return `<h3>${s.side === 'long' ? 'Long' : 'Short'} am ${name}</h3>
    ${row('In der Mitte', `Hälfte ging weiter ${s.side === 'long' ? 'unter' : 'über'} den ${name}, Hälfte weniger`, s.median)}
    ${row('Höchstens', `So weit ging es am meisten ${s.side === 'long' ? 'unter' : 'über'} den ${name}`, s.most)}
    <div class="row"><div><b>${name} nicht berührt</b><small>Der Kurs kam nicht bis zur Linie zurück</small></div><strong>${s.untouched} von ${s.count}</strong></div>
    <p class="fine">${s.count === 1 ? '1 fertiger Test' : `${s.count} fertige Tests`}${s.late ? `, davon ${s.late} nachträglich` : ''}.${s.skipped ? ` ${s.skipped} ohne vollständige Messung zählen nicht.` : ''}${s.count < 30 ? ' Unter 30 Tests sagt das noch wenig aus.' : ''}</p>`;
}
let opened = false; // Liste der fertigen Tests aufgeklappt
export function retestsHtml(now: number): string {
  const all = [...journal.tests].sort((a, b) => b.at - a.at || b.createdAt - a.createdAt), open = all.filter((t) => !t.result?.done && !gone(t)), done = all.filter((t) => !open.includes(t));
  return `<section class="card" id="retests"><h2>Retest-Tests</h2>${all.length ? '' : '<p>Noch keine Tests. Setz im Chart bei „Linien von gestern“ einen Long oder Short und tippe auf „Als Test ins Journal“.</p>'}
    ${(['long', 'short'] as const).map((s) => summary(all, s)).map((s) => (s ? sumHtml(s) : '')).join('')}
    ${open.map((t) => card(t, now)).join('')}
    ${done.length ? `<details id="retests-done" ${opened ? 'open' : ''}><summary>Beendete Tests (${done.length})</summary>${done.map((t) => card(t, now)).join('')}</details>` : ''}
    <p class="fine">Zählt nicht zu Monatsziel und Statistik. Gemessen wird bis zum Ziel, die Einstiegskerze zählt nicht mit.${all.length ? `<br>Quelle: Kraken Futures (PF_XBTUSD), 15-Minuten-Kerzen${checked ? `, ${age(checked, now)}` : ''}${failed ? ', gerade nicht erreichbar' : ''}` : ''}</p></section>`;
}
export const keepOpen = (root: HTMLElement) => { const d = root.querySelector<HTMLDetailsElement>('#retests-done'); if (d) opened = d.open; };
