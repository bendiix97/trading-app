import './style.css';
import { mountCalculator } from './calculator';
import { mountJournal } from './journalView';
import { mountBell } from './bell';
import type { Focus } from './chartView';
import { renderMarket } from './market';
import { renderNews } from './news';
import { moreHtml, rulesHtml } from './more';
import { COINS, type Coin, type Currency } from './coins';
import { showSchool } from './schoolView';
import { renderSignals, scores, signalSwitches } from './signalsView';
import type { StrategyId } from './strategies';
import { currency, onChange, refresh, showCalculator, showSignals, signalChoice, strategyChoice } from './store';

const TITLES: Record<string, string> = { markt: 'Markt', chart: 'Chart', signale: 'Signale', rechner: 'Trade-Check', journal: 'Journal', mehr: 'Mehr', regelwerk: 'Regelwerk', news: 'Kalender', schule: 'Chart-Schule' };
// Bereiche heißen „v-…“, damit der Browser bei #regelwerk nicht selbst dorthin springt.
const view = (id: string) => document.getElementById(id)!;
view('v-mehr').innerHTML = moreHtml;
view('v-regelwerk').innerHTML = rulesHtml;
const { show: showJournal, watch: watchJournal } = mountJournal(view('v-journal'));
const { update: updateCalculator, take } = mountCalculator(view('v-rechner'), (kind) => { showJournal(kind); location.hash = 'journal'; });

declare global { interface Window { theme: { readonly choice: string; set(next: string): void } } } // public/theme.js
const themeButtons = [...document.querySelectorAll<HTMLButtonElement>('[data-theme-choice]')];
const paintTheme = () => themeButtons.forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.themeChoice === window.theme.choice)));
themeButtons.forEach((b) => { b.onclick = () => { window.theme.set(b.dataset.themeChoice!); paintTheme(); }; });
paintTheme();

const currencyButtons = [...document.querySelectorAll<HTMLButtonElement>('[data-currency]')];
const paintCurrency = () => currencyButtons.forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.currency === currency.value)));
currencyButtons.forEach((b) => { b.onclick = () => { currency.set(b.dataset.currency as Currency); paintCurrency(); }; });
paintCurrency();

view('v-signale').innerHTML = signalSwitches;
const coinButtons = [...document.querySelectorAll<HTMLButtonElement>('[data-coin]')];
const paintCoin = () => coinButtons.forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.coin === signalChoice.value)));
coinButtons.forEach((b) => { b.onclick = () => { signalChoice.set(b.dataset.coin as Coin); paintCoin(); }; });
paintCoin();
const strategyButtons = [...document.querySelectorAll<HTMLButtonElement>('[data-strategy]')];
const paintStrategy = () => strategyButtons.forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.strategy === strategyChoice.value)));
strategyButtons.forEach((b) => { b.onclick = () => { strategyChoice.set(b.dataset.strategy as StrategyId); paintStrategy(); }; });
paintStrategy();
const refreshBell = mountBell(view('bell'));

view('signals').addEventListener('click', (e) => {
  const idea = (e.target as Element).closest<HTMLElement>('[data-idea]')?.dataset.idea;
  if (idea) {
    const { currency: unit, ...t } = JSON.parse(idea);
    if (unit !== currency.value) { currency.set(unit); paintCurrency(); }
    take(t);
  }
  const show = (e.target as Element).closest<HTMLElement>('[data-show]')?.dataset.show;
  if (show) { focus = { ...JSON.parse(show), currency: currency.value }; location.hash = 'chart'; }
});

const button = view('refresh') as HTMLButtonElement;
/** Neu zeichnen, ohne aufgeklappte Bereiche zuzuklappen. */
function redraw(root: HTMLElement, html: string): void {
  const name = (d: Element) => (d as HTMLElement).dataset.k ?? d.querySelector('summary')!.textContent;
  const open = new Set([...root.querySelectorAll('details[open]')].map(name));
  root.innerHTML = html;
  root.querySelectorAll('details').forEach((d) => { d.open = open.has(name(d)); });
}
function paintSignals(): void {
  redraw(view('signals'), renderSignals());
  for (const { id, text, ready } of scores()) {
    const e = document.querySelector<HTMLElement>(`[data-score="${id}"]`)!;
    e.textContent = text;
    e.classList.toggle('up', ready);
  }
}
function paint(): void {
  paintCurrency();
  if (document.visibilityState === 'hidden') return;
  redraw(view('v-markt'), renderMarket());
  redraw(view('v-news'), renderNews());
  if (!view('v-signale').hidden) paintSignals();
  updateCalculator();
  view('offline').hidden = navigator.onLine;
}
function route(): void {
  const wanted = /^#signale-(\w+)$/.exec(location.hash)?.[1]; // aus einer Mitteilung
  if (wanted) {
    if (Object.hasOwn(COINS, wanted)) { signalChoice.set(wanted as Coin); paintCoin(); }
    history.replaceState(null, '', '#signale');
  }
  const lesson = /^#schule-([\w-]+)$/.exec(location.hash)?.[1];
  const id = lesson ? 'schule' : Object.hasOwn(TITLES, location.hash.slice(1)) ? location.hash.slice(1) : 'markt';
  for (const key of Object.keys(TITLES)) view(`v-${key}`).hidden = key !== id;
  view('title').textContent = TITLES[id]!;
  button.hidden = id !== 'markt';
  view('currency').hidden = !['markt', 'chart', 'signale', 'rechner'].includes(id);
  const tab = ['regelwerk', 'news', 'schule'].includes(id) ? 'mehr' : id;
  document.querySelectorAll('nav a').forEach((a, i) => {
    if (a.getAttribute('href') !== `#${tab}`) return a.removeAttribute('aria-current');
    a.setAttribute('aria-current', 'page');
    view('pill').style.setProperty('--i', String(i));
  });
  void showChart(id === 'chart');
  if (id === 'signale') paintSignals();
  showSignals(id === 'signale');
  showCalculator(id === 'rechner');
  if (id === 'signale') refreshBell();
  if (id === 'schule') showSchool(view('v-schule'), lesson ?? '');
  if (id === 'journal') { showJournal(); watchJournal(); }
  if (id === 'rechner') updateCalculator();
  scrollTo(0, 0);
}
// Der Chart ist groß und wird erst geladen, wenn man ihn öffnet.
let focus: Focus | null = null;
let chart: Promise<typeof import('./chartView')> | null = null;
async function showChart(open: boolean): Promise<void> {
  const root = view('v-chart');
  if (!open && !chart) return;
  if (!chart) root.innerHTML = '<p>Chart wird geladen …</p>';
  try {
    const m = await (chart ??= import('./chartView').then((c) => { c.mountChart(root, (idea) => { take(idea); location.hash = 'rechner'; }); return c; }));
    if (focus && !root.hidden) { m.setFocus(focus); focus = null; }
    m.setOpen(!root.hidden && document.visibilityState === 'visible');
  } catch (e) {
    console.warn('Chart', e);
    chart = null;
    root.innerHTML = '<div class="card warn"><b>Der Chart konnte nicht geladen werden.</b><p>Prüf deine Verbindung.</p><button type="button" class="button">Neu laden</button></div>';
    root.querySelector('button')!.onclick = () => location.reload();
  }
}
document.addEventListener('visibilitychange', () => void showChart(!view('v-chart').hidden));
// Eine App auf dem Home-Bildschirm lädt beim Zurückkehren nicht neu. Deshalb selbst nach einer neuen Version schauen.
let lastCheck = 0;
const mine = [...document.querySelectorAll('script[src*="assets/"],link[href*="assets/"]')].map((e) => (e.getAttribute('src') ?? e.getAttribute('href')!).split('/').at(-1)!);
async function checkVersion(): Promise<void> {
  if (!import.meta.env.PROD || !navigator.onLine || Date.now() - lastCheck < 60_000) return;
  lastCheck = Date.now();
  try {
    const res = await fetch('./', { cache: 'no-cache' });
    const html = await res.text();
    if (res.ok && html.includes('id="v-markt"') && mine.some((f) => !html.includes(f))) view('update').hidden = false;
  } catch { /* offline: beim nächsten Mal */ }
}
view('update').onclick = () => location.reload();
const wake = () => { if (document.visibilityState === 'visible') { paint(); void refresh(); void checkVersion(); refreshBell(); watchJournal(); } };

button.onclick = async () => { button.classList.add('busy'); await refresh(true); button.classList.remove('busy'); };
onChange(paint);
addEventListener('hashchange', route);
addEventListener('online', wake);
addEventListener('offline', paint);
addEventListener('pageshow', wake);
document.addEventListener('visibilitychange', wake);
setInterval(wake, 10_000); // Alter der Werte auffrischen, geladen wird nur, was fällig ist
route();
wake();

if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  navigator.serviceWorker.addEventListener('message', (e) => { const url = (e.data as { open?: string } | null)?.open; if (url) location.hash = new URL(url).hash; });
  void navigator.serviceWorker.register('./sw.js').then(() => navigator.serviceWorker.ready).then((reg) => {
    const files = [...document.querySelectorAll<HTMLElement>('script[src],link[href]')].map((e) => (e as HTMLScriptElement).src || (e as HTMLLinkElement).href);
    reg.active?.postMessage([new URL('./', location.href).href, ...files]);
  }).catch((e) => console.warn('Offline-Speicher nicht verfügbar', e));
}
