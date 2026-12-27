# python3 tests/dt_test.py   Prüft scripts/dt_kern.py mit künstlichen Kursen.
import os, sys, unittest
import numpy as np
sys.path.insert(0, os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'scripts'))
import dt_kern as K, dt_runde2 as R

def market(T=24 * 60, C=3, seed=1):
    r = np.random.default_rng(seed); step = r.normal(0, 0.01, (T, C)); c = 100 * np.exp(np.cumsum(step, 0)); o = np.vstack([np.full((1, C), 100.0), c[:-1]])
    return dict(t0=0, coins=['BTCUSDT', 'ETHUSDT', 'AAAUSDT'][:C], O=o, H=np.maximum(o, c) * 1.002, L=np.minimum(o, c) * 0.998, C=c, Q=np.ones((T, C)) * 1e6, B=np.ones((T, C)) * 5e5, F=np.zeros((T, C)))
def flat(T=24 * 60, C=3):
    x = np.full((T, C), 100.0); return dict(t0=0, coins=['BTCUSDT', 'ETHUSDT', 'AAAUSDT'][:C], O=x.copy(), H=x.copy(), L=x.copy(), C=x.copy(), Q=np.ones((T, C)), B=np.ones((T, C)), F=np.zeros((T, C)))
one = lambda *a: np.array(a)

class Kern(unittest.TestCase):
    def go(self, d, t, c, side, hold, sd=0.05, **k): return K.play(d, np.full(d['C'].shape, sd), one(t), one(c), one(side), hold, **k)
    def test_einstieg_naechste_eroeffnung_und_schluss_nach_zeit(self):
        d = flat(); d['O'][11, 2] = 102; d['H'][11:, 2] = 110; d['L'][11:, 2] = 101; d['C'][14, 2] = 107.1
        r = self.go(d, 10, 2, 1, 4)
        self.assertEqual((r['at'][0], r['until'][0], r['stopped'][0]), (11, 15, False))
        self.assertAlmostEqual(r['gross'][0], 0.05 / 0.05, 9)
        self.assertAlmostEqual(r['net'][0], (0.05 - 0.001 * 2.05) / 0.05, 9)  # 0,10 % je Seite bei kleineren Coins
    def test_kosten_btc_kleiner_und_doppelt(self):
        d = flat()
        self.assertAlmostEqual(self.go(d, 10, 0, 1, 4)['net'][0], -0.0014 / 0.05, 9)
        self.assertAlmostEqual(self.go(d, 10, 0, 1, 4, cost=2)['net'][0], -0.0028 / 0.05, 9)
    def test_stop_zaehlt_ab_einstiegskerze_und_sprung(self):
        d = flat(); d['L'][11, 0] = 95; r = self.go(d, 10, 0, 1, 4); self.assertEqual((r['until'][0], bool(r['stopped'][0])), (12, True)); self.assertAlmostEqual(r['gross'][0], -1, 9)
        d = flat(); d['O'][12, 0] = d['L'][12, 0] = 90; self.assertAlmostEqual(self.go(d, 10, 0, 1, 4)['gross'][0], -2, 9)
        d = flat(); d['O'][12, 0] = d['H'][12, 0] = 110; self.assertAlmostEqual(self.go(d, 10, 0, -1, 4)['gross'][0], -2, 9)
        d = flat(); d['L'][10, 0] = 50; self.assertFalse(self.go(d, 10, 0, 1, 4)['stopped'][0])  # Kerze vor dem Einstieg zählt nicht
        d = flat(); d['L'][15, 0] = 50; self.assertFalse(self.go(d, 10, 0, 1, 4)['stopped'][0])  # nach dem Ende auch nicht
    def test_funding_nur_waehrend_der_position(self):
        d = flat(); d['F'][11, 0] = 0.01; d['F'][13, 0] = 0.001; d['F'][16, 0] = 0.02
        a, b = self.go(d, 10, 0, 1, 4), self.go(d, 10, 0, -1, 4)
        self.assertAlmostEqual(a['net'][0], (-0.0014 - 0.001) / 0.05, 9); self.assertAlmostEqual(b['net'][0], (-0.0014 + 0.001) / 0.05, 9)
    def test_ein_trade_je_coin(self):
        d = flat(); r = K.play(d, np.full(d['C'].shape, 0.05), np.array([10, 12, 14, 12]), np.array([0, 0, 0, 1]), np.array([1, 1, 1, 1]), 4)
        self.assertEqual(sorted(zip(r['c'], r['at'])), [(0, 11), (0, 15), (1, 13)])
    def test_enger_stop_und_fehlende_kerze_kein_trade(self):
        d = flat(); self.assertEqual(len(self.go(d, 10, 0, 1, 4, sd=0.009)['net']), 0)
        d['O'][11, 0] = np.nan; self.assertEqual(len(self.go(d, 10, 0, 1, 4)['net']), 0)
    def test_geloeschter_coin_endet_zum_letzten_kurs(self):
        d = flat(); d['C'][12, 2] = 97
        for k in 'OHLC': d[k][13:, 2] = np.nan
        self.assertAlmostEqual(self.go(d, 10, 2, 1, 8)['gross'][0], -0.6, 9)
    def test_auswahl_der_coins_nur_aus_der_vergangenheit(self):
        d = flat(24 * 80); d['Q'][:, 0] = 5; d['Q'][:, 1] = 3; d['Q'][:, 2] = 4; d['Q'][24 * 50:, 1] = 1000
        u = K.universe(d, 2)
        self.assertFalse(u[:24 * 30].any()); self.assertEqual(u[24 * 49].tolist(), [True, False, True]); self.assertEqual(u[24 * 50 + 23].tolist(), [True, False, True]); self.assertEqual(u[24 * 51].tolist()[1], True)
    def test_kein_blick_in_die_zukunft(self):
        d = market(24 * 90); cut = 24 * 75 + 7; e = {k: (v.copy() if isinstance(v, np.ndarray) else v) for k, v in d.items()}; r = np.random.default_rng(9)
        for k in 'OHLCQB': e[k][cut:] *= r.uniform(0.5, 2, e[k][cut:].shape)
        e['F'][cut:] = 0.01
        a, b = K.signals(d, 3), K.signals(e, 3)
        self.assertGreater(len(a), 150); fired = 0
        for x, y in zip(a, b):
            s, z = x['S'][:cut], y['S'][:cut]; fired += int((s != 0).any()); np.testing.assert_array_equal(s, z, x['name'])
        self.assertGreater(fired, 100)
    def test_wochen_und_korrektur(self):
        r = np.random.default_rng(3); w = r.normal(0, 1, (150, 100)); p = K.reality(w, 2000)
        self.assertGreater(p.min(), 0.01); w[:, 7] += 0.6; p = K.reality(w, 2000); self.assertLess(p[7], 0.01); self.assertGreater(np.delete(p, 7).min(), 0.01)
class Runde2(unittest.TestCase):
    def pair(self, days, cut, C=3):
        d = market(24 * days, C); r = np.random.default_rng(5); d['F'][::8] = r.normal(0, 0.0006, d['F'][::8].shape); d['Q'] = d['Q'] * r.lognormal(0, 1, d['Q'].shape); e = {k: (v.copy() if isinstance(v, np.ndarray) else v) for k, v in d.items()}
        for k in 'OHLCQB': e[k][cut:] *= r.uniform(0.5, 2, e[k][cut:].shape)
        e['F'][cut:] = 0.01; return d, e
    def test_kombinationen_ohne_zukunft(self):
        cut = 24 * 150 + 7; d, e = self.pair(170, cut); a, b = R.combos(d, 3), R.combos(e, 3); self.assertEqual(len(a), 8)
        for x, y in zip(a, b): self.assertTrue((x['S'][:cut] != 0).any(), x['name']); np.testing.assert_array_equal(x['S'][:cut], y['S'][:cut], x['name'])
    def test_modelle_ohne_zukunft(self):
        cut = 24 * 230 + 7; d, e = self.pair(300, cut); a, b = R.models(d, (1970, 4), (1970, 10)), R.models(e, (1970, 4), (1970, 10)); self.assertEqual(len(a), 8)
        self.assertGreater(sum(int((x['S'][:cut] != 0).any()) for x in a), 3)
        for x, y in zip(a, b): np.testing.assert_array_equal(x['S'][:cut], y['S'][:cut], x['name']); self.assertFalse(x['S'][:24 * 90 - 1].any()); self.assertLessEqual(int((x['S'] != 0).sum(1).max()), 5)
    def test_modell_findet_einen_eingebauten_vorteil(self):
        N = 30; d = market(24 * 300, 3, 8); r = np.random.default_rng(6); d.update({k: np.repeat(d[k][:, :1], N, 1) for k in 'QBF'}, coins=['BTCUSDT', 'ETHUSDT'] + [f'A{i}USDT' for i in range(N - 2)]); lr = r.normal(0, 0.01, (24 * 300, N)); day = np.arange(len(lr)) // 24; s = np.where(r.random((301, N)) > 0.5, 1, -1); lr += 0.0015 * np.where(day[:, None] > 0, s[day // 2], 0)  # Richtung hält zwei Tage
        c = 100 * np.exp(np.cumsum(lr, 0)); o = np.vstack([np.full((1, N), 100.0), c[:-1]]); d.update(O=o, C=c, H=np.maximum(o, c) * 1.001, L=np.minimum(o, c) * 0.999); sd = K.daily_sd(d)
        for v in R.models(d, (1970, 7), (1970, 10)):
            if '24h' in v['name'] and '1x' in v['name']: t, c_ = np.nonzero(v['S']); q = K.play(d, sd, t, c_, v['S'][t, c_], 24); self.assertGreater(len(q['net']), 40); self.assertGreater(q['net'].mean(), 0.05, v['name'])
if __name__ == '__main__': unittest.main()
