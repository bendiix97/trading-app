import { describe, expect, it } from 'vitest';
import { readPrices } from '../src/livePrices';

const EUR = ['BTC/EUR', 'ETH/EUR'];
const m = (...data: unknown[]) => ({ channel: 'ticker', type: 'update', data });
describe('Live-Kurse', () => {
  it('liest beide Coins', () => expect(readPrices(m({ symbol: 'BTC/EUR', last: 50000.5 }, { symbol: 'ETH/EUR', last: 1500 }), EUR)).toEqual({ 'BTC/EUR': 50000.5, 'ETH/EUR': 1500 }));
  it('fremde Währung, fremder Coin, unmögliche Werte: nichts', () => {
    for (const d of [{ symbol: 'BTC/USD', last: 1 }, { symbol: 'SOL/EUR', last: 1 }, { symbol: 'BTC/EUR', last: 0 }, { symbol: 'BTC/EUR', last: '5' }, { symbol: 'BTC/EUR', last: NaN }, null, {}]) expect(readPrices(m(d), EUR)).toEqual({});
    for (const x of [null, 5, {}, { channel: 'heartbeat' }, { channel: 'ticker', data: 1 }, { channel: 'ohlc', data: [{ symbol: 'BTC/EUR', last: 1 }] }]) expect(readPrices(x, EUR)).toEqual({});
  });
});
