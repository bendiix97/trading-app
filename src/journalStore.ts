// Speichert das Journal nur auf diesem Gerät. Beschädigte Daten werden beiseitegelegt, nie überschrieben.
import { isRetest, type Retest } from './retest';
import { isTrade, merge, type JournalFile, type Trade } from './journal';
import { unsaved } from './review';

const KEY = 'journal-v1';
interface Data { goal: number; trades: Trade[]; tests: Retest[]; lastBackup: number | null; saved: number | null } // saved: Alles bis dahin steht in einer Datei, auch nach dem Laden auf einem neuen Gerät
const EMPTY: Data = { goal: 6, trades: [], tests: [], lastBackup: null, saved: null };
let problem = '';

function read(): Data {
  let raw: string | null;
  try { raw = localStorage.getItem(KEY); } catch { problem = 'Der Speicher dieses Geräts ist gesperrt. Das Journal kann nichts speichern.'; return { ...EMPTY }; }
  if (raw === null) return { ...EMPTY };
  try {
    const j = JSON.parse(raw) as Data;
    if (!Array.isArray(j.trades)) throw new Error('Aufbau');
    const good = j.trades.filter(isTrade);
    if (good.length < j.trades.length) setAside(raw, `${j.trades.length - good.length} Trade(s) sind beschädigt und werden nicht gezählt.`);
    const given: unknown[] = Array.isArray(j.tests) ? j.tests : [], tests = given.filter(isRetest);
    if (tests.length < given.length) setAside(raw, `${given.length - tests.length} Retest-Test(s) sind beschädigt und werden nicht gezählt.`);
    const lastBackup = typeof j.lastBackup === 'number' ? j.lastBackup : null;
    return { goal: j.goal > 0 ? j.goal : 6, trades: good, tests, lastBackup, saved: typeof j.saved === 'number' ? j.saved : lastBackup };
  } catch {
    setAside(raw, 'Das Journal ist beschädigt und konnte nicht gelesen werden.');
    return { ...EMPTY };
  }
}
function setAside(raw: string, text: string): void {
  try { localStorage.setItem(`${KEY}-beschaedigt-${Date.now()}`, raw); } catch { /* Meldung unten reicht */ }
  problem = `${text} Die Originaldaten wurden beiseitegelegt. Lade am besten deine letzte Sicherung.`;
}

let data = read();
addEventListener('storage', (e) => { if (e.key === KEY) data = read(); });

function save(next: Data, quiet = false): boolean { // quiet: von selbst gespeichert, eine Meldung bleibt stehen
  try { localStorage.setItem(KEY, JSON.stringify(next)); } catch {
    problem = 'Speichern fehlgeschlagen. Der letzte Schritt wurde nicht übernommen.';
    return false;
  }
  data = next;
  if (!quiet) problem = '';
  void navigator.storage?.persist?.().catch(() => false);
  return true;
}

export const journal = {
  get trades(): readonly Trade[] { return data.trades; },
  get tests(): readonly Retest[] { return data.tests; },
  get goal() { return data.goal; },
  get lastBackup() { return data.lastBackup; },
  /** Neue oder geänderte Einträge, die noch in keiner Datei stehen. */
  unsaved: (now: number) => unsaved([...data.trades, ...data.tests], data.saved, now),
  get problem() { return problem; },
  put: (t: Trade) => save({ ...data, trades: [...data.trades.filter((x) => x.id !== t.id), t] }),
  track: (t: Trade) => save({ ...data, trades: data.trades.map((x) => (x.id === t.id ? t : x)) }, true),
  remove: (id: string) => save({ ...data, trades: data.trades.filter((t) => t.id !== id) }),
  putTest: (t: Retest) => save({ ...data, tests: [...data.tests.filter((x) => x.id !== t.id), t] }),
  trackTest: (t: Retest) => save({ ...data, tests: data.tests.map((x) => (x.id === t.id ? t : x)) }, true),
  removeTest: (id: string) => save({ ...data, tests: data.tests.filter((t) => t.id !== id) }),
  setGoal: (goal: number) => save({ ...data, goal }),
  markBackup: () => { const now = Date.now(); return save({ ...data, lastBackup: now, saved: now }); },
  load(file: JournalFile): { added: number; updated: number; tests: number } | null {
    const m = merge(data.trades, file.trades), x = merge(data.tests, file.tests ?? []), now = Date.now();
    const saved = unsaved([...data.trades, ...data.tests], data.saved, now).count ? data.saved : now; // Geladenes steht schon in der Datei
    return save({ ...data, saved, trades: m.trades, tests: x.trades, goal: data.trades.length ? data.goal : file.goal }) ? { added: m.added, updated: m.updated, tests: x.added + x.updated } : null;
  },
};
