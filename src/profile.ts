// Volumen-Profil des sichtbaren Bereichs: wie viel zu welchem Preis gehandelt wurde. Ohne Netz und Anzeige.
import type { Candle } from './chartTools';

export interface Slice { low: number; high: number; volume: number; vwap?: number }
export interface Profile { low: number; step: number; rows: Float64Array } // rows: Menge je Stufe ab low, von unten nach oben

/** Höhe einer Stufe: der nächste runde Betrag ab einem Bildpunkt. Nie feiner als der Kursschritt und nie mehr als 1.000 Stufen über die Spanne. */
export function stepFor(pixel: number, span: number, tick: number): number {
  const least = Math.max(pixel, span / 1000, tick) * (1 - 1e-9), ten = 10 ** Math.floor(Math.log10(least));
  return Number((ten * [1, 2, 5, 10].find((n) => n * ten >= least)!).toPrecision(1));
}

/** Kraken nennt je Kerze nur die Menge und den Durchschnittspreis. Deshalb verteilt sich die Menge unter und über ihm je gleichmäßig, und zwar so, dass genau dieser Durchschnitt herauskommt.
    Ohne Durchschnittspreis gleichmäßig von Tief bis Hoch.
    Die Stufen liegen auf festen Preisen (Vielfache von step), damit gleiche Kerzen beim Schieben immer gleiche Balken ergeben. */
export function profile(slices: Slice[], step: number): Profile | null {
  let low = Infinity, high = -Infinity, total = 0;
  for (const s of slices) { low = Math.min(low, s.low); high = Math.max(high, s.high); total += s.volume; }
  if (!(total > 0)) return null;
  const stepOf = (price: number) => Math.floor(price / step + 1e-9), base = stepOf(low), rows = new Float64Array(stepOf(high) - base + 1);
  const parts = slices.flatMap(({ low, high, volume, vwap: v }): Slice[] => {
    if (v === undefined || !(high > low) || v < low || v > high) return [{ low, high, volume }];
    const under = (volume * (high - v)) / (high - low);
    return [{ low, high: v, volume: under }, { low: v, high, volume: volume - under }];
  });
  for (const s of parts) {
    const first = stepOf(s.low), last = stepOf(s.high), span = s.high - s.low;
    let left = s.volume; // Der Rest geht in die oberste Stufe, so geht beim Runden nichts verloren
    for (let r = first; r < last; r++) {
      const part = Math.min(left, Math.max(0, (s.volume * ((r + 1) * step - Math.max(s.low, r * step))) / span));
      rows[r - base]! += part;
      left -= part;
    }
    rows[last - base]! += left;
  }
  return { low: Number((base * step).toPrecision(12)), step, rows };
}

const STEPS = [1, 5, 15, 30, 60, 240, 1440], REACH = 719; // Kraken gibt je Abruf 720 Kerzen, die letzte läuft noch
/** Welche feineren Kerzen machen das Profil genauer? Die feinsten, die vom linken Bildrand bis jetzt reichen, sonst die gröbsten darunter. */
export function finer(minutes: number, left: number, now: number): number | null {
  const all = STEPS.filter((s) => s < minutes && minutes % s === 0);
  return all.find((s) => now - left <= REACH * s * 60_000) ?? all.at(-1) ?? null;
}

/** Ersetzt jede Kerze durch ihre feineren Teile. Fehlt davon etwas, verteilt sich der Rest über die ganze Kerze. So zählt immer genau die Menge der Kerze. Beide Listen nach Zeit sortiert. */
export function slices(bars: Candle[], fine: Candle[], minutes: number): Slice[] {
  const out: Slice[] = [], pick = ({ low, high, volume, vwap }: Candle): Slice => ({ low, high, volume, vwap });
  let i = 0;
  for (const bar of bars) {
    const end = bar.timestamp + minutes * 60_000, near = bar.volume * 1e-6;
    while (i < fine.length && fine[i]!.timestamp < bar.timestamp) i++;
    const parts: Candle[] = [];
    let sum = 0;
    for (; i < fine.length && fine[i]!.timestamp < end; i++) { parts.push(fine[i]!); sum += fine[i]!.volume; }
    if (!parts.length || sum > bar.volume + near || parts.some((p) => p.low < bar.low || p.high > bar.high)) { out.push(pick(bar)); continue; }
    out.push(...parts.map(pick));
    if (bar.volume - sum > near) out.push({ low: bar.low, high: bar.high, volume: bar.volume - sum });
  }
  return out;
}
