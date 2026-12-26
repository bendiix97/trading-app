// Wann ein Gerät eine Mitteilung bekommt. Nutzt dieselben Regeln wie die App. Kein Zugriff aufs Netz.
import type { Fees, Side } from '../src/calc';
import { COINS, pairOf, type Coin, type Currency } from '../src/coins';
import { moneyIn } from '../src/format';
import { checkSetup, HOUR, type Bar } from '../src/signals';
import { readSubscription, type Subscription } from './push';

export interface Wish { subscription: Subscription; coins: Coin[]; currency: Currency; fees: Record<Coin, Fees> }
export interface Device extends Wish { ready: Partial<Record<Coin, Side>>; sent: Partial<Record<`${Coin}-${Side}`, number>>; tested: number }
export interface Note { title: string; body: string; tag: string; coin: Coin | null }
const ids = Object.keys(COINS) as Coin[];
const PAUSE = 4 * 3_600_000; // so lange keine zweite Mitteilung für denselben Coin und dieselbe Richtung

const isFee = (v: unknown) => typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= 5;
export function readWish(x: unknown): Wish | null {
  const w = x as Partial<Wish> | null, subscription = readSubscription(w?.subscription);
  if (!w || !subscription || !Array.isArray(w.coins) || (w.currency !== 'eur' && w.currency !== 'usd')) return null;
  const coins = ids.filter((c) => w.coins!.includes(c));
  if (!coins.length || !ids.every((c) => { const f = w.fees?.[c]; return f && [f.entry, f.stop, f.target, f.open].every(isFee); })) return null;
  const fees = Object.fromEntries(ids.map((c) => { const { entry, stop, target, open } = w.fees![c]; return [c, { entry, stop, target, open }]; })) as Record<Coin, Fees>;
  return { subscription, coins, currency: w.currency, fees };
}

export interface Market { h1: Bar[]; h4: Bar[] } // nur geschlossene Kerzen
const hour = new Intl.DateTimeFormat('de-DE', { timeZone: 'Europe/Berlin', hour: '2-digit', minute: '2-digit' });

/** Prüft einen Coin für ein Gerät. Ändert nur ready und sent am Gerät. Meldet, wenn ein Setup neu 6 von 6 erreicht. */
export function review(d: Device, coin: Coin, m: Market, news: boolean | null, now: number): Note | null {
  const info = COINS[coin], money = (n: number) => moneyIn(d.currency)(n, info.digits);
  const s = checkSetup(m.h4, m.h1, d.fees[coin], news, money, info.tick);
  if (s.verdict !== 'ready' || !s.side) { delete d.ready[coin]; return null; }
  const before = d.ready[coin], key = `${coin}-${s.side}` as const;
  d.ready[coin] = s.side;
  if (before === s.side || now - (d.sent[key] ?? 0) < PAUSE) return null;
  d.sent[key] = now;
  const closed = (m.h1.at(-1)!.t + HOUR) * 1000;
  return {
    title: `${info.name}: Setup erfüllt (${s.met}/${s.conditions.length})`,
    body: `${s.side === 'long' ? 'Long' : 'Short, nur mit Margin'}. ${pairOf(coin, d.currency).label} schloss um ${hour.format(closed)} Uhr bei ${money(s.entry)}. Bitte selbst im Chart prüfen.`,
    tag: coin, coin,
  };
}
