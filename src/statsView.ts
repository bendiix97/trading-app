// Statistik im Journal: Zahlen, Verlauf zum Antippen und Aufteilung. Gerechnet wird in journal.ts und review.ts.
import { cls, inR } from './balance';
import { DASH, dec, esc } from './format';
import { stats, type Kind, type Trade } from './journal';
import { course, groups, turned, type Step } from './review';

export const day = (d: string) => d.split('-').reverse().join('.');
export const statRow = (name: string, value: string, help: string, c = '') => `<div class="row"><div><b>${name}</b><small>${help}</small></div><strong class="${c}">${value}</strong></div>`;
const share = (n: number | null) => (n === null ? DASH : `${dec(n * 100, 0)} %`);
export const trades = (n: number) => `${n} ${n === 1 ? 'Trade' : 'Trades'}`;

const W = 300, H = 96, PAD = 6;
/** Stellen im Bild, die Kurve beginnt bei 0R vor dem ersten Trade. */
function places(steps: Step[]): { x: number; y: number }[] {
  const sums = [0, ...steps.map((s) => s.sum)], low = Math.min(...sums), high = Math.max(...sums), span = high - low || 1;
  return sums.map((v, i) => ({ x: PAD + (i / steps.length) * (W - 2 * PAD), y: PAD + ((high - v) / span) * (H - 2 * PAD) }));
}
const restText = (steps: Step[]) => `${day(steps[0]!.trade.exit!.date)} bis ${day(steps.at(-1)!.trade.exit!.date)}. Tippe auf die Linie.`;
function curve(steps: Step[]): string {
  const at = places(steps), end = at.at(-1)!, sums = steps.map((s) => s.sum);
  const dot = `M${end.x} ${end.y.toFixed(1)}h0`;
  return `<div class="curve"><b>Verlauf</b><svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" role="img" aria-label="Summe nach ${trades(steps.length)}: ${inR(sums.at(-1)!)}, höchstens ${inR(Math.max(0, ...sums))}, mindestens ${inR(Math.min(0, ...sums))}"><path class="zero" d="M0 ${at[0]!.y.toFixed(1)}H${W}"/><path class="line" d="${at.map((p, i) => `${i ? 'L' : 'M'}${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join('')}"/><path class="ring" d="${dot}"/><path class="dot" d="${dot}"/></svg><small>${restText(steps)}</small></div>`;
}
/** Antippen oder darüberfahren zeigt den einzelnen Trade. */
export function bindCurve(root: HTMLElement, own: () => Trade[]): void {
  const show = (e: PointerEvent) => {
    const svg = (e.target as Element).closest<SVGElement>('.curve svg'), { steps } = svg ? course(own()) : { steps: [] };
    if (!svg || !steps.length) return;
    const box = svg.getBoundingClientRect(), i = Math.max(1, Math.min(steps.length, Math.round((((e.clientX - box.left) / box.width) * W - PAD) / (W - 2 * PAD) * steps.length))), p = places(steps)[i]!, s = steps[i - 1]!;
    svg.querySelectorAll('.dot,.ring').forEach((d) => d.setAttribute('d', `M${p.x} ${p.y.toFixed(1)}h0`));
    svg.nextElementSibling!.textContent = `Trade ${i} am ${day(s.trade.exit!.date)}: ${inR(s.r)}, zusammen ${inR(s.sum)}`;
  };
  root.addEventListener('pointerdown', show);
  root.addEventListener('pointermove', show);
}

/** fold: gemerkter Zustand aufklappbarer Bereiche. */
export function statsHtml(own: Trade[], kept: Trade[], kind: Kind, fold: (key: string) => string): string {
  const all = stats(own), rules = stats(kept), { steps, drop } = course(own), parts = groups(own), lost = turned(own);
  const body = all.count ? `
    ${steps.length > 1 ? curve(steps) : ''}
    ${statRow('Abgeschlossene Trades', String(all.count), `${all.wins} Gewinner`)}
    ${statRow('Trefferquote', share(all.hitRate), 'So viele deiner Trades waren im Plus')}
    ${statRow('Summe', inR(all.sum), 'Alle Ergebnisse zusammen, nach Gebühren', cls(all.sum))}
    ${statRow('Erwartung pro Trade', inR(all.expectancy!), 'So viel bringt dir ein Trade im Schnitt', cls(all.expectancy!))}
    ${statRow('Längste Verlustserie', String(all.losingStreak), 'So viele Verluste gab es höchstens hintereinander')}
    ${statRow('Größter Rückgang', inR(-drop), 'So weit ging es höchstens vom besten Stand nach unten')}
    ${lost.known ? statRow('Erst im Plus, dann Verlust', `${lost.count} von ${lost.known}`, 'Verluste, die vorher schon bei +1R oder mehr standen') : ''}
    ${statRow('Nur mit Regeln', rules.count ? inR(rules.sum) : DASH, `${trades(rules.count)}, bei denen du alle Regeln eingehalten hast`, cls(rules.sum))}
    ${parts.length ? `<details ${fold('teile')}><summary>Aufgeteilt</summary>${parts.map((g) => `<table class="parts"><thead><tr><th scope="col">${g.name}</th><th scope="col">Trades</th><th scope="col">Treffer</th><th scope="col">Im Schnitt</th></tr></thead><tbody>${g.rows.map((r) => `<tr><th scope="row">${esc(r.label)}</th><td>${r.count}</td><td>${share(r.hitRate)}</td><td class="${cls(r.expectancy!)}">${inR(r.expectancy!)}</td></tr>`).join('')}</tbody></table>`).join('')}</details>` : ''}
    ${all.count < 30 ? '<p class="fine">Unter 30 Trades sagen diese Zahlen noch wenig aus. Glück und Pech spielen da eine große Rolle.</p>' : parts.some((g) => g.rows.some((r) => r.count < 30)) ? '<p class="fine">Beim Aufteilen gilt: Unter 30 Trades in einer Zeile sagen die Zahlen noch wenig aus.</p>' : ''}`
    : `<div class="big">${DASH}</div><p>Noch keine abgeschlossenen Trades. Prüf einen Trade im Rechner und tippe dort auf „Ins Journal übernehmen“.</p><a class="button ghost" href="#rechner">Zum Rechner</a>`;
  return `<section class="card"><h2>Statistik (${kind === 'uebung' ? 'Übung' : 'Echt'})</h2>${body}
    <details ${fold('was-r')}><summary>Was heißt „R“?</summary><p>1R ist der Betrag, den du am Stop verlierst, mit Gebühren. Stop erreicht heißt −1R. Gewinnst du doppelt so viel, sind das +2R. So kannst du Trades vergleichen, egal wie groß dein Konto ist.</p></details></section>`;
}
