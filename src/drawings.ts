// Die Zeichnungen im Chart, nur auf diesem Gerät gespeichert. Chart und Journal greifen beide darauf zu, damit Werkzeug und Übung gleich bleiben.
import { isDrawing, type Drawing } from './chartTools';
import { journal } from './journalStore';
import { matchTools } from './practice';
import { readLocal, writeLocal } from './store';

const KEY = 'zeichnungen-v1';
export const drawings: Record<string, Drawing[]> = {};
for (const [key, all] of Object.entries(readLocal<Record<string, unknown>>(KEY, {}))) if (Array.isArray(all)) drawings[key] = all.filter(isDrawing);

export const keepDrawings = () => writeLocal(KEY, drawings);
/** Preise der offenen Übungen übernehmen. true: Mindestens eine Zeichnung ist jetzt anders. */
export function followJournal(): boolean {
  const changed = matchTools(drawings, journal.trades);
  if (changed) keepDrawings();
  return changed;
}
