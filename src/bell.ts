// Mitteilungen bei 6/6, auch wenn die App zu ist. Der Dienst dazu liegt in worker/.
import { savedSettings } from './calculator';
import { COINS, type Coin } from './coins';
import { age } from './format';
import { currency, readLocal, writeLocal } from './store';

const URL_ = import.meta.env.VITE_PUSH_URL as string | undefined;
const KEY = 'mitteilungen-v1';
const ids = Object.keys(COINS) as Coin[];
interface Saved { on: boolean; coins: Coin[]; sent: string; at: number }

async function call(path: string, body?: object): Promise<{ checked?: number | null; key?: string }> {
  const r = await fetch(URL_ + path, { method: body ? 'POST' : 'GET', ...(body ? { body: JSON.stringify(body) } : {}), cache: 'no-store', credentials: 'omit', referrerPolicy: 'no-referrer', signal: AbortSignal.timeout(12_000) });
  if (!r.ok) throw new Error(`Status ${r.status}`);
  return r.json();
}
const bytes = (s: string) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));

/** Gibt eine Funktion zurück, die beim Öffnen der App und des Tabs den Stand auffrischt. */
export function mountBell(root: HTMLElement): () => void {
  if (!URL_) { root.hidden = true; return () => {}; }
  const raw = readLocal<Partial<Saved>>(KEY, {});
  const chosen = Array.isArray(raw.coins) ? ids.filter((c) => raw.coins!.includes(c)) : ids;
  const saved: Saved = { on: raw.on === true, coins: chosen.length ? chosen : ids, sent: String(raw.sent ?? ''), at: Number(raw.at) || 0 };
  let checked: number | null = null, busy = false, message = '', bad = false;
  const keep = () => writeLocal(KEY, saved);
  const able = 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
  const iPhone = /iPhone|iPad/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

  function paint(): void {
    const open = root.querySelector('details')?.open ?? false;
    let inside: string;
    if (!able) inside = `<p>${iPhone ? 'Dafür muss die App auf dem Home-Bildschirm liegen: in Safari auf „Teilen“, dann „Zum Home-Bildschirm“. Danach dort öffnen.' : 'Dieser Browser kann keine Mitteilungen empfangen.'}</p>`;
    else if (Notification.permission === 'denied') inside = '<p>Mitteilungen sind für diese App gesperrt. Erlaube sie in den Einstellungen deines Geräts unter „Mitteilungen“.</p>';
    else {
      const late = checked !== null && Date.now() - checked > 20 * 60_000;
      inside = `<p>Du bekommst eine Mitteilung, sobald ein Setup neu 6 von 6 erfüllt. Geprüft wird alle 5 Minuten, auch bei geschlossener App.</p>
        <div class="switch three" role="group" aria-label="Coins für Mitteilungen">${ids.map((c) => `<button type="button" data-bell-coin="${c}" aria-pressed="${saved.coins.includes(c)}">${COINS[c].name}</button>`).join('')}</div>
        ${saved.on ? `<p class="${late ? 'down' : ''}">${checked ? `Zuletzt vollständig geprüft: ${age(checked, Date.now())}${late ? ' Der Dienst hängt gerade, verlass dich nicht darauf.' : ''}` : 'Noch keine Prüfung bestätigt.'}</p>
        <div class="actions"><button type="button" id="bell-test">Test schicken</button><button type="button" id="bell-off">Ausschalten</button></div>`
          : '<button type="button" class="button main" id="bell-on">Mitteilungen einschalten</button><p class="fine">Der Dienst speichert dafür die Push-Adresse dieses Geräts, die Coins, die Währung und die Gebührensätze aus dem Rechner. Beim Ausschalten wird alles gelöscht.</p>'}`;
    }
    root.innerHTML = `<details class="card help" ${open ? 'open' : ''}><summary><span>Mitteilung bei 6/6: ${saved.on && able && Notification.permission === 'granted' ? 'An' : 'Aus'}</span></summary>${inside}<p role="status" class="${bad ? 'down' : 'up'}">${message}</p></details>`;
    root.querySelectorAll<HTMLButtonElement>('button').forEach((b) => { b.disabled = busy; });
  }
  async function run(work: () => Promise<string>, failed: string): Promise<void> {
    if (busy) return;
    busy = true; message = ''; paint();
    try { message = await work(); bad = false; } catch (e) { console.warn('Mitteilungen', e); message = failed; bad = true; }
    busy = false; paint();
  }

  const current = async () => (await navigator.serviceWorker.ready).pushManager.getSubscription();
  /** Meldet dem Dienst Gerät, Coins, Währung und Gebühren. Ohne force nur, wenn sich etwas geändert hat oder der letzte Stand alt ist. */
  async function report(force: boolean): Promise<void> {
    const sub = await current();
    if (!sub) { // Der Browser hat die Anmeldung verworfen. Lieber ehrlich „Aus“ als still nichts schicken.
      saved.on = false; keep();
      throw new Error('Anmeldung fehlt');
    }
    const j = sub.toJSON();
    const wish = { subscription: { endpoint: sub.endpoint, p256dh: j.keys?.p256dh, auth: j.keys?.auth }, coins: saved.coins, currency: currency.value, fees: Object.fromEntries(ids.map((c) => [c, savedSettings(c).fees])) };
    const text = JSON.stringify(wish);
    if (!force && text === saved.sent && Date.now() - saved.at < 12 * 3_600_000) { checked = (await call('/stand')).checked ?? null; return; }
    checked = (await call('/geraet', wish)).checked ?? null;
    Object.assign(saved, { on: true, sent: text, at: Date.now() });
    keep();
  }
  const OFFLINE = 'Der Dienst ist nicht erreichbar. Versuch es später noch einmal.';

  root.onclick = (e) => {
    const b = (e.target as Element).closest<HTMLElement>('button');
    if (!b) return;
    if (b.dataset.bellCoin) {
      const c = b.dataset.bellCoin as Coin, old = saved.coins, next = ids.filter((x) => (x === c) !== old.includes(x));
      if (!next.length) { message = 'Mindestens ein Coin muss gewählt sein.'; bad = true; return paint(); }
      saved.coins = next;
      if (!saved.on) { message = ''; keep(); return paint(); }
      void run(async () => { try { await report(true); } catch (x) { saved.coins = old; throw x; } return ''; }, `${OFFLINE} Deine Auswahl ist unverändert.`);
    } else if (b.id === 'bell-on') {
      // Die Frage muss direkt auf den Tipp folgen, sonst zeigt das iPhone sie nicht.
      const asked = Notification.requestPermission();
      void run(async () => {
        if ((await asked) !== 'granted') return '';
        const { key } = await call('/schluessel'), reg = await navigator.serviceWorker.ready;
        await (await reg.pushManager.getSubscription())?.unsubscribe(); // könnte noch zu einem alten Schlüssel gehören
        await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: bytes(key!) });
        await report(true);
        return 'Eingeschaltet. Schick dir am besten gleich einen Test.';
      }, 'Einschalten hat nicht geklappt. Versuch es später noch einmal.');
    } else if (b.id === 'bell-off') {
      void run(async () => {
        const sub = await current();
        if (sub) { await call('/weg', { endpoint: sub.endpoint }); await sub.unsubscribe(); }
        Object.assign(saved, { on: false, sent: '' });
        keep();
        return 'Ausgeschaltet.';
      }, OFFLINE);
    } else if (b.id === 'bell-test') {
      void run(async () => { await call('/test', { endpoint: (await current())!.endpoint }); return 'Test verschickt. Er sollte gleich ankommen.'; }, 'Der Test hat nicht geklappt. Warte 20 Sekunden und versuch es noch einmal.');
    }
  };
  let last = 0;
  paint();
  return () => {
    if (busy || !saved.on || !able || !navigator.onLine || Date.now() - last < 60_000) return;
    last = Date.now();
    void report(false).then(() => { if (!busy) paint(); }).catch((e) => {
      console.warn('Mitteilungen', e);
      if (!saved.on) { message = 'Die Mitteilungen wurden vom Gerät abgemeldet. Bitte neu einschalten.'; bad = true; }
      if (!busy) paint();
    });
  };
}
