// Holt feinere Kerzen von Kraken für das Volumen-Profil. Höchstens ein Abruf je Minute und Zeiteinheit.
import { toCandle, type Candle } from './chartTools';
import { pairOf, type Coin, type Currency } from './coins';
import { fetchJson, parsers } from './sources';

const FRESH = 60_000, RETRY = 10_000;
interface Kept { list: Candle[] | null; time: number; tried: number; busy: boolean }
const kept = new Map<string, Kept>();

/** Was schon da ist, sofort. Ist es zu alt, kommt Neues nach und ready meldet sich. Klappt das nicht, gilt der letzte Stand weiter: Fertige Kerzen ändern sich nicht. */
export function fineCandles(coin: Coin, currency: Currency, minutes: number, now: number, ready: () => void): Candle[] | null {
  const pair = pairOf(coin, currency), id = `${pair.query}-${minutes}`, k = kept.get(id) ?? { list: null, time: 0, tried: 0, busy: false };
  kept.set(id, k);
  if (!k.busy && now - k.time >= FRESH && now - k.tried >= RETRY) {
    Object.assign(k, { busy: true, tried: now });
    fetchJson(`https://api.kraken.com/0/public/OHLC?pair=${pair.query}&interval=${minutes}`)
      .then((j) => { k.list = parsers.bars(coin, currency)(j).map(toCandle); k.time = Date.now(); })
      .catch((e) => console.warn('Volumen-Profil', e))
      .finally(() => { k.busy = false; ready(); });
  }
  return k.list;
}
