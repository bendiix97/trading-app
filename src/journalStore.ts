// Speichert das Journal nur auf diesem Gerät. Beschädigte Daten werden beiseitegelegt, nie überschrieben.
import { isTrade, merge, type JournalFile, type Trade } from './journal';

const KEY = 'journal-v1';
interface Data { goal: number; trades: Trade[]; lastBackup: number | null }
const EMPTY: Data = { goal: 6, trades: [], lastBackup: null };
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
    return { goal: j.goal > 0 ? j.goal : 6, trades: good, lastBackup: typeof j.lastBackup === 'number' ? j.lastBackup : null };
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
  get goal() { return data.goal; },
  get lastBackup() { return data.lastBackup; },
  get problem() { return problem; },
  put: (t: Trade) => save({ ...data, trades: [...data.trades.filter((x) => x.id !== t.id), t] }),
  track: (t: Trade) => save({ ...data, trades: data.trades.map((x) => (x.id === t.id ? t : x)) }, true),
  remove: (id: string) => save({ ...data, trades: data.trades.filter((t) => t.id !== id) }),
  setGoal: (goal: number) => save({ ...data, goal }),
  markBackup: () => save({ ...data, lastBackup: Date.now() }),
  load(file: JournalFile): { added: number; updated: number } | null {
    const m = merge(data.trades, file.trades);
    return save({ ...data, trades: m.trades, goal: data.trades.length ? data.goal : file.goal }) ? m : null;
  },
};
