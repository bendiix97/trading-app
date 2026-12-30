import './style.css';
import { mountCalculator } from './calculator';
import { berlinDay, type Trade } from './journal';
import { mountJournal } from './journalView';
import { openPrices } from './livePrices';
import { priceCard, renderMarket } from './market';
import { renderNews } from './news';
import { moreHtml, rulesHtml } from './more';
import { COINS, type Coin, type Currency } from './coins';
import { forgetOld, showSchool } from './schoolView';
import { renderLage } from './lageView';
import { currency, needTrend, onChange, putPrices, refresh, showCalculator, showLage } from './store';
import { settleTrend, trendOpen } from './trendJournal';
import { day } from './statsView';
import { clock } from './format';
import { checkVersion, reloadApp, STAND } from './version';

const TITLES: Record<string, string> = { markt: 'Markt', chart: 'Chart', lage: 'Lage', rechner: 'Trade-Check', journal: 'Journal', mehr: 'Mehr', regelwerk: 'Regelwerk', news: 'Kalender', schule: 'Chart-Schule' };
// Bereiche heißen „v-…“, damit der Browser bei #regelwerk nicht selbst dorthin springt.
const view = (id: string) => document.getElementById(id)!;
view('v-mehr').innerHTML = moreHtml;
view('v-regelwerk').innerHTML = rulesHtml;
const { show: showJournal, toTests, toTrade, watch: watchJournal, changed: journalChanged } = mountJournal(view('v-journal'), (t) => { review = t; location.hash = 'chart'; });
let review: Trade | null = null, coin: Coin | null = null; // diesen Trade oder Coin zeigt der Chart beim Öffnen
document.addEventListener('click', (e) => { coin = ((e.target as Element).closest<HTMLElement>('a[data-coin]')?.dataset.coin as Coin | undefined) ?? null; });
const { update: updateCalculator, take, trend: openTrend, setAccount } = mountCalculator(view('v-rechner'), (kind) => { showJournal(kind); location.hash = 'journal'; });

declare global { interface Window { theme: { readonly choice: string; set(next: string): void } } } // public/theme.js
const themeButtons = [...document.querySelectorAll<HTMLButtonElement>('[data-theme-choice]')];
const paintTheme = () => themeButtons.forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.themeChoice === window.theme.choice)));
themeButtons.forEach((b) => { b.onclick = () => { window.theme.set(b.dataset.themeChoice!); paintTheme(); }; });
paintTheme();

const currencyButtons = [...document.querySelectorAll<HTMLButtonElement>('[data-currency]')];
const paintCurrency = () => currencyButtons.forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.currency === currency.value)));
currencyButtons.forEach((b) => { b.onclick = () => { currency.set(b.dataset.currency as Currency); paintCurrency(); }; });
paintCurrency();
onChange(paintCurrency); // auch der Chart stellt um

const button = view('refresh') as HTMLButtonElement;
/** Neu zeichnen, ohne aufgeklappte Bereiche zuzuklappen. */
function redraw(root: HTMLElement, html: string): void {
  const name = (d: Element) => (d as HTMLElement).dataset.k ?? d.querySelector('summary')!.textContent;
  const open = new Set([...root.querySelectorAll('details[open]')].map(name));
  root.innerHTML = html;
  root.querySelectorAll('details').forEach((d) => { d.open = open.has(name(d)); });
}
// „Markt“ live: nur die beiden Kurskarten neu zeichnen, damit Tippen und Aufklappen im Rest nicht gestört wird.
let live: { cur: Currency; stop: () => void } | null = null;
function watchPrices(): void {
  const cur = currency.value, want = !view('v-markt').hidden && document.visibilityState === 'visible';
  if (live && (!want || live.cur !== cur)) { live.stop(); live = null; }
  if (want && !live) live = { cur, stop: openPrices(cur, (prices, time) => { if (prices) putPrices(cur, prices, time); paintPrices(); }) };
}
const drawn = new Map<string, string>(); // zuletzt gezeichnete Kurskarten
function paintPrices(): void {
  for (const coin of Object.keys(COINS) as Coin[]) {
    const old = view('v-markt').querySelector(`[data-price=${coin}]`), html = priceCard(coin, Date.now());
    if (!old || drawn.get(coin) === html) continue;
    // Die Karte selbst bleibt stehen, sonst geht ein Tipp verloren
    const next = document.createElement('template');
    next.innerHTML = html;
    old.className = next.content.firstElementChild!.className;
    old.innerHTML = next.content.firstElementChild!.innerHTML;
    drawn.set(coin, html);
  }
}
function paint(): void {
  drawn.clear();
  watchPrices();
  paintCurrency();
  if (document.visibilityState === 'hidden') return;
  redraw(view('v-markt'), renderMarket());
  redraw(view('v-news'), renderNews());
  if (!view('v-lage').hidden) redraw(view('v-lage'), renderLage());
  updateCalculator();
  view('offline').hidden = navigator.onLine;
}
let newsFrom = 'mehr'; // „Zurück“ im Kalender führt dorthin, wo man herkam
view('v-news').addEventListener('click', (e) => { if ((e.target as Element).closest('.back')) { e.preventDefault(); location.hash = newsFrom; } });
let shown = 'mehr';
function route(): void {
  if (/^#signale/.test(location.hash)) history.replaceState(null, '', '#lage'); // alte Adresse
  const lesson = /^#schule-([\w-]+)$/.exec(location.hash)?.[1];
  const id = lesson ? 'schule' : Object.hasOwn(TITLES, location.hash.slice(1)) ? location.hash.slice(1) : 'markt';
  if (id === 'news' && shown !== 'news') newsFrom = shown;
  shown = id;
  for (const key of Object.keys(TITLES)) view(`v-${key}`).hidden = key !== id;
  view('title').textContent = TITLES[id]!;
  button.hidden = id !== 'markt';
  view('currency').hidden = !['markt', 'lage', 'rechner'].includes(id); // im Chart steht sie bei Coin und Zeiteinheit
  document.body.classList.toggle('on-chart', id === 'chart'); // dort ohne Kopfzeile, der Platz gehört den Kerzen
  const tab = ['regelwerk', 'news', 'schule'].includes(id) ? 'mehr' : id;
  document.querySelectorAll('nav a').forEach((a, i) => {
    if (a.getAttribute('href') !== `#${tab}`) return a.removeAttribute('aria-current');
    a.setAttribute('aria-current', 'page');
    view('pill').style.setProperty('--i', String(i));
  });
  void showChart(id === 'chart');
  watchPrices();
  if (id === 'lage') redraw(view('v-lage'), renderLage());
  showLage(id === 'lage');
  showCalculator(id === 'rechner');
  if (id === 'schule') showSchool(view('v-schule'), lesson ?? '');
  if (id === 'journal') { showJournal(); watchJournal(); }
  if (id === 'rechner') updateCalculator();
  scrollTo(0, 0);
}
// Der Chart ist groß und wird erst geladen, wenn man ihn öffnet.
let chart: Promise<typeof import('./chartView')> | null = null;
async function showChart(open: boolean): Promise<void> {
  const root = view('v-chart');
  if (!open && !chart) return;
  if (!chart) root.innerHTML = '<p>Chart wird geladen …</p>';
  try {
    const m = await (chart ??= import('./chartView').then((c) => {
      c.mountChart(root, {
        check: (idea) => { take(idea); location.hash = 'rechner'; },
        tests: () => { addEventListener('hashchange', toTests, { once: true }); location.hash = 'journal'; },
        journal: () => { showJournal('uebung'); location.hash = 'journal'; },
        account: setAccount,
        trade: (id) => { addEventListener('hashchange', () => toTrade(id), { once: true }); location.hash = 'journal'; },
      });
      return c;
    }));
    if (open && coin) m.showCoin(coin);
    if (open && review) m.showTrade(review);
    if (open) review = coin = null;
    m.setOpen(!root.hidden && document.visibilityState === 'visible');
  } catch (e) {
    console.warn('Chart', e);
    chart = null;
    if (open) void checkVersion(newVersion, 'chart'); // nach einem Update fehlt die alte Datei auf dem Server
    root.innerHTML = '<div class="card warn"><b>Der Chart konnte nicht geladen werden.</b><p>Prüf deine Verbindung.</p><button type="button" class="button">Neu laden</button></div>';
    root.querySelector('button')!.onclick = reloadApp;
  }
}
document.addEventListener('visibilitychange', () => void showChart(!view('v-chart').hidden));
// Eine App auf dem Home-Bildschirm lädt beim Zurückkehren nicht neu. Deshalb selbst nach einer neuen Version schauen.
const newVersion = () => { view('update').hidden = false; };
view('update').onclick = reloadApp;
if (STAND) view('stand').textContent = `Version vom ${day(berlinDay(STAND))}, ${clock(STAND, STAND)}`;
view('search').onclick = async () => {
  view('stand').textContent = 'Wird geprüft …';
  const r = await checkVersion(newVersion, 'knopf');
  view('stand').textContent = r === 'gleich' ? 'Du hast die neueste Version.' : r === 'neu' ? 'Neue Version gefunden, sie wird geladen.' : 'Gerade nicht erreichbar. Versuch es später noch einmal.';
};
const wake = () => { if (document.visibilityState === 'visible') { paint(); void refresh(); void checkVersion(newVersion); watchJournal(); } };
view('v-lage').addEventListener('click', (e) => {
  const c = (e.target as Element).closest<HTMLElement>('[data-take]')?.dataset.take;
  if (c === 'btc' || c === 'eth') { openTrend(c); location.hash = 'rechner'; }
});
needTrend(trendOpen);

button.onclick = async () => { button.classList.add('busy'); await refresh(true); button.classList.remove('busy'); };
onChange(() => { if (settleTrend()) journalChanged(); else if (!view('v-journal').hidden) watchJournal(); paint(); });
addEventListener('hashchange', route);
addEventListener('online', wake);
addEventListener('offline', paint);
addEventListener('pageshow', wake);
document.addEventListener('visibilitychange', wake);
setInterval(wake, 10_000); // Alter der Werte auffrischen, geladen wird nur, was fällig ist
forgetOld();
route();
wake();

if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  void navigator.serviceWorker.register('./sw.js').then(() => navigator.serviceWorker.ready).then((reg) => {
    const files = [...document.querySelectorAll<HTMLElement>('script[src],link[href]')].map((e) => (e as HTMLScriptElement).src || (e as HTMLLinkElement).href);
    reg.active?.postMessage([new URL('./', location.href).href, ...files]);
  }).catch((e) => console.warn('Offline-Speicher nicht verfügbar', e));
}
