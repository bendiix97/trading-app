# Tests zur Suche über viele Märkte: python3 tests/breit_test.py
import datetime as dt, importlib.util, os, sys, tempfile, unittest
from zoneinfo import ZoneInfo
import numpy as np
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'scripts')); sys.dont_write_bytecode = True
def script(name): s = importlib.util.spec_from_file_location(name.replace('-', '_'), os.path.join(sys.path[0], name + '.py')); m = importlib.util.module_from_spec(s); s.loader.exec_module(m); return m
class Laden(unittest.TestCase):
    def test_zeiten_sind_new_yorker_ortszeit(self):
        H = script('breit-holen'); x = H.parse(['20150701 093000;1;3;0.5;2;0', '20150105 093000;1;2;1;1;0', '20150105 093000;9;9;9;9;0'])
        self.assertEqual([dt.datetime.fromtimestamp(t, dt.timezone.utc).strftime('%m-%d %H:%M') for t in x[:, 0]], ['01-05 14:30', '07-01 13:30']); self.assertEqual(x[1, 1:].tolist(), [1, 3, 0.5, 2]); self.assertEqual(x[0, 1], 1)
    def test_gesperrte_jahre_werden_nie_angefragt(self):
        H = script('breit-holen'); asked = []; H.part = lambda *a: asked.append(a) or []
        with tempfile.TemporaryDirectory() as d:
            self.assertRaises(SystemExit, H.main, [d, '2019', '2020', 'GRXEUR'])
            for m in ('NSXUSD', 'SPXUSD'): self.assertRaises(SystemExit, H.main, [d, '2020', '2020', m, '--ende'])
        self.assertEqual(asked, [])
import breit_kern as K
BER = ZoneInfo('Europe/Berlin')
def walk(days=80, seed=1, M=510, step=0.0004, a=540, gap=0.0):
    """Zufallskurse in Minuten, nur Börsenzeit"""
    r = np.random.default_rng(seed); rows, p, d, n = [], 100.0, dt.date(2015, 1, 5), 0
    while n < days:
        if d.weekday() < 5:
            t0 = dt.datetime(d.year, d.month, d.day, a // 60, a % 60, tzinfo=BER).timestamp(); c = p * np.exp(np.cumsum(r.normal(0, step, M))); o = np.concatenate([[p], c[:-1]])
            rows.append(np.column_stack([t0 + 60 * np.arange(M), o, np.maximum(o, c) * (1 + step / 4), np.minimum(o, c) * (1 - step / 4), c])); p = c[-1] * np.exp(r.normal(0, gap)); n += 1
        d += dt.timedelta(1)
    return np.vstack(rows)
class Gitter(unittest.TestCase):
    def test_boersenzeit_mit_sommerzeit_und_luecken(self):
        x = walk(120); keep = np.ones(len(x), bool); keep[510 * 3 + 100:510 * 3 + 130] = False; keep[510 * 5:510 * 5 + 300] = False; g = K.grid(x[keep], 'Europe/Berlin', 540, 510)
        self.assertEqual(g['x'].shape, (119, 510, 4)); self.assertEqual(g['short'], 1); self.assertTrue((g['x'][3, 100:130] == x[510 * 3 + 99, 4]).all()); self.assertEqual(g['x'][-1, 0, 0], x[-510, 1]); self.assertEqual(g['when'][0], dt.date(2015, 1, 5))
    def test_vortag_atr_und_uebliche_bewegung_kennen_nur_die_vergangenheit(self):
        x = walk(60, gap=0.004); g = K.grid(x, 'Europe/Berlin', 540, 510); p = K.prepare(g['x']); y = x.copy(); y[510 * 40:, 1:] *= 1.5; q = K.prepare(K.grid(y, 'Europe/Berlin', 540, 510)['x'])
        for k in ('prev', 'atr', 'usual'): np.testing.assert_array_equal(p[k][:41], q[k][:41])
        self.assertEqual(p['prev'][10], g['x'][9, -1, 3]); self.assertAlmostEqual(p['usual'][20, 99], np.mean([abs(g['x'][i, 99, 3] / g['x'][i, 0, 0] - 1) for i in range(6, 20)]), 12)
class Mappe(unittest.TestCase):
    def test_einheit_ist_die_tagesschwankung_und_maerkte_zaehlen_gleich(self):
        t = [dict(m='A', day=dt.date(2015, 1, 5), side=1, entry=100.0, price=101.0, atr=2.0), dict(m='B', day=dt.date(2015, 1, 6), side=-1, entry=10.0, price=9.9, atr=0.4), dict(m='A', day=dt.date(2015, 1, 13), side=-1, entry=100.0, price=101.0, atr=2.0)]
        f = K.facts(t, dt.date(2015, 1, 5), dt.date(2015, 1, 19), {'A': 0.0001, 'B': 0.0002}, 1); u = [(1 - 0.0001 * 2.01) / 2, (0.1 - 0.0002 * 19.9) / 0.4, (-1 - 0.0001 * 201) / 2]; u[0] = (1 - 0.0001 * 201) / 2
        np.testing.assert_allclose(f['r'], u, atol=1e-12); np.testing.assert_allclose(f['s'], [u[0] + u[1], u[2]], atol=1e-12); self.assertEqual(list(f['years']), [2015]); self.assertAlmostEqual(f['years'][2015], sum(u), 12); self.assertEqual(f['n'], 3)
    def test_korrektur_erkennt_echtes_und_verwirft_zufall(self):
        r = np.random.default_rng(1); S = r.normal(0, 1, (30, 470)); p, t = K.reality(S, 3000); self.assertGreater(p.min(), 0.05); S[4] += 0.3; p, t = K.reality(S, 3000); self.assertLess(p[4], 0.01); self.assertGreater(np.delete(p, 4).min(), 0.05)
def market(x, m='GRXEUR'): return K.market(m, x)
def full(days=60, seed=3, step=0.0002, tz='Europe/London', first=dt.date(2015, 1, 5)):
    """Zufallskurse rund um die Uhr, Montag bis Freitag"""
    r = np.random.default_rng(seed); rows, p, d, n = [], 100.0, first, 0
    while n < days:
        if d.weekday() < 5:
            t0 = dt.datetime(d.year, d.month, d.day, tzinfo=ZoneInfo(tz)).timestamp(); c = p * np.exp(np.cumsum(r.normal(0, step, 1440))); o = np.concatenate([[p], c[:-1]]); rows.append(np.column_stack([t0 + 60 * np.arange(1440), o, np.maximum(o, c), np.minimum(o, c), c])); p = c[-1]; n += 1
        d += dt.timedelta(1)
    return np.vstack(rows)
class Regeln(unittest.TestCase):
    def test_schwacher_schluss(self):
        x = walk(60); D = market(x); g = D['x']; i = next(i for i in range(25, 50) if D['when'][i].weekday() < 4); g[i, :, :] = 100.0; g[i, 50, 1] = 101; g[i, 60, 2] = 99; g[i, 400:505, 3] = 99.1; g[i, 505, 0] = 99.2; g[i, 505:, 1:] = 200; g[i + 1, 505, 0] = 100.5
        t = [q for q in K.RULES[1](D)[0] if q['day'] == D['when'][i]]; self.assertEqual(len(t), 1); self.assertEqual((t[0]['side'], t[0]['entry'], t[0]['price']), (1, 99.2, 100.5)); self.assertEqual(t[0]['atr'], D['atr'][i])
        g[i, 400:505, 3] = 99.5; own, rest = K.RULES[1](D); self.assertFalse([q for q in own if q['day'] == D['when'][i]]); self.assertTrue([q for q in rest if q['day'] == D['when'][i]])
        self.assertFalse([q for q in own + rest if q['day'].weekday() == 4]); self.assertTrue(all(q['nights'] == 1 for q in own + rest))
    def test_nacht(self):
        D = market(walk(60)); own, rest = K.RULES[3](D); q = own[7]; i = D['when'].index(q['day']); self.assertEqual((q['entry'], q['price'], q['side']), (D['x'][i, 505, 0], D['x'][i + 1, 5, 0], 1)); self.assertEqual(D['when'][i + 1] - q['day'], dt.timedelta(1)); self.assertFalse([q for q in own if q['day'].weekday() == 4])
        q = rest[7]; i = D['when'].index(q['day']); self.assertEqual((q['entry'], q['price'], q['nights']), (D['x'][i, 5, 0], D['x'][i, 505, 0], 0))
    def test_zahltage(self):
        self.assertEqual([d for d in range(1, 31) if K.payday(dt.date(2015, 8, d))], [5, 10, 14, 20, 25, 28]); self.assertEqual([d for d in range(1, 32) if K.payday(dt.date(2015, 5, d))], [5, 8, 15, 20, 25, 29]); self.assertEqual([d for d in range(1, 29) if K.payday(dt.date(2015, 2, d))], [5, 10, 13, 20, 25])
        x = full(60); D = market(x, 'USDJPY'); own, rest = K.RULES[2](D); q = own[2]; T = ZoneInfo('Asia/Tokyo'); f = lambda h, m: x[np.searchsorted(x[:, 0], dt.datetime(q['day'].year, q['day'].month, q['day'].day, h, m, tzinfo=T).timestamp()), 1]
        self.assertTrue(K.payday(q['day'])); self.assertEqual((q['entry'], q['price'], q['side'], q['nights']), (f(3, 0), f(9, 55), 1, 3 if q['day'].weekday() == 3 else 1)); self.assertFalse([q for q in rest if K.payday(q['day'])])
        self.assertEqual({q['nights'] for q in own if q['day'].weekday() == 3}, {3}); self.assertEqual({q['nights'] for q in own if q['day'].weekday() != 3}, {1})
    def test_goldnacht(self):
        x = full(60); D = market(x, 'XAUUSD'); own, rest = K.RULES[4](D); q = own[9]; T = ZoneInfo('Europe/London'); f = lambda d, h, m: x[np.searchsorted(x[:, 0], dt.datetime(d.year, d.month, d.day, h, m, tzinfo=T).timestamp()), 1]
        self.assertEqual((q['entry'], q['price'], q['nights']), (f(q['day'], 15, 0), f(q['day'] + dt.timedelta(1), 10, 30), 1)); self.assertFalse([q for q in own if q['day'].weekday() == 4]); q = rest[9]; self.assertEqual((q['entry'], q['price']), (f(q['day'], 10, 30), f(q['day'], 15, 0)))
    def test_regel_5_und_6_gleich_wie_im_nasdaq_test(self):
        N = script('nq-test'); x = walk(90, M=390, a=570, gap=0.004, seed=8); g = K.grid(x, 'Europe/Berlin', 570, 390); D = dict(m='X', M=390, when=g['when'], x=g['x'], **K.prepare(g['x']))
        for new, old in ((5, 2), (6, 5)):
            a = [(q['day'], q['side'], q['entry'], q['price']) for q in K.RULES[new](D)[0]]; b = [(g['when'][q['day']], q['side'], q['entry'], q['price']) for q in N.play(old, g['x'], N.prepare(g['x']))]; self.assertGreater(len(a), 10); self.assertEqual(a, b)
    def test_die_zukunft_aendert_keinen_einstieg(self):
        x = full(200, seed=5); cut = dt.datetime(2015, 9, 16, 12, 0, tzinfo=BER).timestamp(); y = x.copy(); y[y[:, 0] >= cut, 1:] *= 1.02
        for k, m in ((1, 'GRXEUR'), (2, 'USDJPY'), (3, 'GRXEUR'), (4, 'XAUUSD'), (5, 'GRXEUR'), (6, 'GRXEUR')):
            f = lambda z: [(q['day'], q['side'], q['entry'], q['atr']) for q in K.RULES[k](market(z, m))[0] if q['day'] < dt.date(2015, 9, 16)]; self.assertGreater(len(f(x)), 5); self.assertEqual(f(x), f(y))
    def test_auf_zufallskursen_bleibt_minus_kosten(self):
        for k in K.RULES:
            t = [q for s in range(6) for q in K.RULES[k](market(full(260, seed=20 + s), {2: 'USDJPY', 4: 'XAUUSD'}.get(k, 'GRXEUR')))[0]]; r = np.array([q['side'] * (q['price'] / q['entry'] - 1) for q in t]); self.assertLess(abs(r.mean() / r.std() * np.sqrt(len(r))), 3, k)
    def test_unterschied_zum_halten(self):
        r = np.random.default_rng(2); mk = lambda n, mu: [dict(m='GRXEUR', day=dt.date(2015, 1, 5) + dt.timedelta(int(i)), side=1, entry=100.0, price=100 + e, atr=1.0, nights=0) for i, e in zip(r.integers(0, 700, n), r.normal(mu, 1, n))]
        self.assertLess(abs(K.versus(mk(400, 0.2), mk(400, 0.2), dt.date(2015, 1, 5), dt.date(2017, 1, 1))), 3); self.assertGreater(K.versus(mk(400, 0.5), mk(400, 0), dt.date(2015, 1, 5), dt.date(2017, 1, 1)), 4)
    def test_finanzierung_je_nacht(self):
        q = dict(m='A', day=dt.date(2015, 1, 5), side=1, entry=100.0, price=100.0, atr=1.0); f = lambda n: K.facts([{**q, 'nights': n}], dt.date(2015, 1, 5), dt.date(2015, 1, 19), {'A': 0.0001}, 1)['r'][0]; self.assertAlmostEqual(f(0), -0.02, 12); self.assertAlmostEqual(f(1), -0.03, 12)
class Nachbesserung(unittest.TestCase):
    def fx(self, weeks=30, wrong=()):
        """Wochen von Sonntag 17 Uhr bis Freitag 17 Uhr New York, in den Wochen aus wrong geht die Uhr der Quelle eine Stunde vor"""
        N = ZoneInfo('America/New_York'); out = []
        for k in range(weeks):
            d = dt.date(2019, 1, 6) + dt.timedelta(7 * k); a, b = (dt.datetime(q.year, q.month, q.day, 17, tzinfo=N).timestamp() for q in (d, d + dt.timedelta(5))); t = np.arange(a, b, 60) - (3600 if k in wrong else 0); out.append(np.column_stack([t, *[np.full(len(t), 100.0 + k)] * 4]))
        return np.vstack(out)
    def test_uhr_wird_je_woche_am_wochenstart_und_ende_geprueft(self):
        good = self.fx(); x, moved, odd = K.clock(self.fx(wrong=(9, 10, 11))); self.assertEqual((moved, odd), (3, 0)); np.testing.assert_array_equal(x, good); x, moved, odd = K.clock(good); self.assertEqual((moved, odd), (0, 0)); np.testing.assert_array_equal(x, good)
        late = np.delete(good, slice(int(np.searchsorted(good[:, 4], 105.0)), int(np.searchsorted(good[:, 4], 105.0)) + 60), 0); x, moved, odd = K.clock(late); self.assertEqual((moved, odd), (0, 1)); np.testing.assert_array_equal(x, late)
        # Woche ab 10.03.2019 (USA schon Sommerzeit, Europa nicht): Fehlt die erste Stunde, zählt das Ende am Freitag. In anderen Wochen nicht.
        for week, want in ((9, (1, 0)), (20, (0, 1))): bad = self.fx(wrong=(week,)); i = int(np.searchsorted(bad[:, 4], 100.0 + week)); bad = np.delete(bad, slice(i, i + 60), 0); x, moved, odd = K.clock(bad); self.assertEqual((moved, odd), want)
    def test_in_umstellungswochen_reicht_eines_der_beiden_enden(self):
        bad = self.fx(wrong=(9,)); k = int(np.searchsorted(bad[:, 4], 110.0)); x, moved, odd = K.clock(np.delete(bad, slice(k - 60, k), 0)); self.assertEqual((moved, odd), (1, 0))
    def test_fehlende_minuten_aus_anderen_paaren(self):
        t = np.arange(10.0) * 60; bars = lambda v, drop=(): np.array([[q, v, v * 1.01, v * 0.99, v] for i, q in enumerate(t) if i not in drop]); x = bars(100.0, (2, 3, 4, 8)); ej, eu, gj, gu = bars(121.0, (3, 4)), bars(1.1), bars(150.0, (4,)), bars(1.25)
        y, n = K.fill(x, [(ej, eu, -1), (gj, gu, -1)], 0, 8 * 60); self.assertEqual(n, 2); self.assertEqual((y[:, 0] / 60).astype(int).tolist(), [0, 1, 2, 3, 5, 6, 7, 9]); self.assertAlmostEqual(y[2, 1], 110.0); self.assertAlmostEqual(y[3, 1], 120.0); self.assertEqual(y[1, 1], 100.0)
        self.assertAlmostEqual(K.fill(x, [(bars(90.0), bars(1.2), 1)], 0, 180)[0][2, 4], 108.0)
    def test_zahltag_braucht_nur_kurse_bei_ein_und_ausstieg(self):
        x = full(60); D = market(x, 'USDJPY'); day = K.RULES[2](D)[0][3]['day']; T = ZoneInfo('Europe/London'); a = dt.datetime(day.year, day.month, day.day, 9, tzinfo=T).timestamp(); y = x[(x[:, 0] < a) | (x[:, 0] > a + 6 * 3600)]; E = market(y, 'USDJPY'); self.assertNotIn(day, E['when'])
        f = lambda q: [(t['entry'], t['price'], t['atr']) for t in K.RULES[2](q)[0] if t['day'] == day]; self.assertEqual(len(f(E)), 1); self.assertEqual(f(E), f(D))
    def test_vergleich_mit_gleicher_mischung_der_wochentage(self):
        r = np.random.default_rng(4); d0 = dt.date(2015, 1, 5); mk = lambda days: [dict(m='USDJPY', day=d, side=1, entry=100.0, price=100 + (1.0 if d.weekday() == 4 else 0) + e, atr=1.0, nights=0) for d, e in zip(days, r.normal(0, 0.5, len(days)))]
        every = [d0 + dt.timedelta(i) for i in range(700)]; own = mk([d for d in every if d.weekday() == 4][::2] + [d for d in every if d.weekday() == 1][::8]); rest = mk([d for d in every if d.weekday() < 5]); a, z = d0, dt.date(2017, 1, 1); self.assertGreater(K.versus(own, rest, a, z), 4); self.assertLess(abs(K.versus(own, rest, a, z, mix=True)), 2)
class Endpruefung(unittest.TestCase):
    def test_urteil(self):
        E = script('breit-ende'); good = dict(mean=0.05, years={y: 1.0 for y in range(2020, 2027)}, markets=dict(a=1, b=1), rest=3, double=0.01, hold=2.0); f = lambda **k: E.verdict({**good, **k}, 0.01)
        self.assertEqual(f(), 'bestanden'); self.assertEqual(f(years={**{y: 1.0 for y in range(2020, 2025)}, 2025: -1, 2026: -1}), 'bestanden'); self.assertEqual(E.verdict(good, -0.001), 'Kandidat')
        for bad in (dict(rest=-1), dict(double=-0.01), dict(hold=1.0), dict(markets=dict(a=1, b=-1)), dict(years={**{y: 1.0 for y in range(2020, 2024)}, 2024: -1, 2025: -1, 2026: -1})): self.assertEqual(f(**bad), 'Kandidat', bad)
        self.assertEqual(f(mean=-0.01), 'durchgefallen')
    def test_bereich_zieht_ganze_wochen(self):
        E = script('breit-ende'); r = np.random.default_rng(1); w = np.repeat(np.arange(300), 2); x = np.repeat(r.normal(0.1, 1, 300), 2); f = dict(w=w, r=x, s=np.bincount(w, x)); lo, hi = E.area(f, 0.025); self.assertAlmostEqual((hi - lo) / 2, 1.96 / np.sqrt(300), delta=0.02); self.assertAlmostEqual((hi + lo) / 2, x.mean(), delta=0.01)
    def test_nur_einmal(self):
        E = script('breit-ende')
        with tempfile.TemporaryDirectory() as d:
            E.LOCK = d + '/sperre.json'; open(d + '/leer.json', 'w').write('{"weiter": []}'); open(d + '/gut.json', 'w').write('{"weiter": [2]}'); self.assertRaises(SystemExit, E.main, [d, d, d + '/leer.json']); self.assertFalse(os.path.exists(E.LOCK))
            self.assertRaises(Exception, E.main, [d + '/fehlt', d, d + '/gut.json']); self.assertTrue(os.path.exists(E.LOCK))  # Die Sperre steht schon vor der Rechnung, auch nach einem Abbruch
            self.assertRaises(SystemExit, E.main, [d, d, d + '/gut.json'])
import breit_runde2 as R2
def slow(D, d, i, side, leave, stop):
    """Langsame Gegenrechnung einer Position, Minute für Minute"""
    x, w = D['x'], D['when']; e = x[d, i, 0]; s = e - side * D['atr'][d] / 2 if stop else None; hit = lambda b: s is not None and (b[2] <= s if side > 0 else b[1] >= s); fill = lambda b: min(b[0], s) if side > 0 else max(b[0], s)
    if leave != 'C' and (d + 1 >= len(x) or w[d + 1] - w[d] != dt.timedelta(1)): return None
    for j in range(i, D['M']):
        if hit(x[d, j]): return fill(x[d, j]), 0
    if leave == 'C': return x[d, -1, 3], 0
    end = 5 if leave == 'N' else i
    for j in range(end):
        if hit(x[d + 1, j]): return fill(x[d + 1, j]), 1
    return x[d + 1, end, 0], 1
class Runde2(unittest.TestCase):
    @classmethod
    def setUpClass(c): c.D = market(walk(330, seed=11, gap=0.004)); c.V = {k: v for k, *v in R2.signals(c.D)}
    def test_zahl_der_varianten(self):
        v = R2.variants(self.D); self.assertEqual(len(v), 544); fam = [q[0][0] for q in v]; self.assertEqual({f: fam.count(f) for f in 'ABCDEF'}, dict(A=288, B=60, C=36, D=16, E=72, F=72)); self.assertEqual(len({q[0] for q in v}), 544)
    def test_ausstieg_gleich_wie_langsame_rechnung(self):
        d, i, side = self.V['A 1/2 Eröffnung 0.25']; n = 0
        for leave in 'CND':
            for stop in (False, True):
                p, nights, ok = R2.outcome(self.D, d, i, side, leave, stop)
                for q in range(0, len(d), 3):
                    r = slow(self.D, d[q], i[q], side[q], leave, stop); self.assertEqual(bool(ok[q]), r is not None)
                    if r: self.assertAlmostEqual(p[q], r[0], 10); self.assertEqual(nights[q], r[1]); n += 1
        self.assertGreater(n, 200)
    def test_bewegung_des_tages(self):
        D = self.D; d, i, side = self.V['A 1/4 Vortag 0.5']; self.assertEqual(set(i), {125}); want = [(t, int(np.sign(D['x'][t, 124, 3] - D['prev'][t]))) for t in range(21, len(D['x'])) if abs(D['x'][t, 124, 3] - D['prev'][t]) > 0.5 * D['atr'][t]]; self.assertEqual(list(zip(d.tolist(), side.tolist())), want)
    def test_ausbruch(self):
        D = self.D; x = D['x']; d, i, side = self.V['B 5T']; want = []
        for t in range(21, len(x)):
            hi, lo = x[t - 5:t, :, 1].max(), x[t - 5:t, :, 2].min()
            for m in range(30, 481, 30):
                c = x[t, m - 1, 3]
                if c > hi or c < lo: want.append((t, m, 1 if c > hi else -1)); break
        self.assertGreater(len(want), 50); self.assertEqual(list(zip(d.tolist(), i.tolist(), side.tolist())), want)
    def test_ruhe_schluss_luecke_unruhe(self):
        D = self.D; x = D['x']; H, L = x[:, :, 1].max(1), x[:, :, 2].min(1); g = H - L; b = set(self.V['B 1T'][0].tolist()); self.assertEqual(set(self.V['C innen'][0].tolist()), {t for t in b if H[t - 1] < H[t - 2] and L[t - 1] > L[t - 2]}); self.assertEqual(set(self.V['C eng7'][0].tolist()), {t for t in b if g[t - 1] == g[t - 7:t].min()})
        d, i, side = self.V['D Lage 0.1']; self.assertEqual(set(i), {505}); t = d[0]; hi, lo = x[t, :505, 1].max(), x[t, :505, 2].min(); u = (x[t, 504, 3] - lo) / (hi - lo); self.assertTrue(u > 0.9 and side[0] == 1 or u < 0.1 and side[0] == -1)
        d, i, side = self.V['E 0.25 5min']; self.assertEqual(d.tolist(), [t for t in range(21, len(x)) if abs(x[t, 0, 0] - D['prev'][t]) > 0.25 * D['atr'][t]]); self.assertEqual(set(i), {5})
        a, hot, cold = (set(self.V[k][0].tolist()) for k in ('A 1/2 Eröffnung 0.5', 'F 1/2 0.5 unruhig', 'F 1/2 0.5 ruhig')); self.assertFalse(hot & cold); self.assertTrue(hot | cold <= a); self.assertTrue(min(hot | cold) >= 121)
    def test_zukunft_aendert_kein_signal(self):
        E = dict(self.D); y = self.D['x'].copy(); t = 300; y[t, 255:] *= 1.03; y[t + 1:] *= 1.03; E = {**E, 'x': y, **K.prepare(y)}; new = {k: v for k, *v in R2.signals(E)}
        for k, (d, i, side) in self.V.items():
            f = lambda v: [q for q in zip(*(a.tolist() for a in v)) if q[0] < t or q[0] == t and q[1] <= 255]; self.assertEqual(f((d, i, side)), f(new[k]), k)
    def test_auf_zufallskursen_kein_gewinn_vor_kosten(self):
        t = []
        for s in range(5):
            D = market(walk(400, seed=50 + s, gap=0.004)); t.append([(q[1]['gross'].sum(), (q[1]['gross'] ** 2).sum()) for q in R2.play(D, 'GRXEUR')])
        t = np.array(t).sum(0); t = t[t[:, 1] > 0]; self.assertGreater(len(t), 500); z = t[:, 0] / np.sqrt(t[:, 1]); self.assertLess(np.abs(z).max(), 5); self.assertLess(abs(z.mean()), 0.3); self.assertLess(z.std(), 1.6)
    def test_modell_lernt_nur_aus_der_vergangenheit_und_findet_echtes(self):
        r = np.random.default_rng(1); n = 9000; F = r.normal(0, 1, (n, 5)); year = np.repeat(np.arange(2011, 2020), 1000); y = 0.5 * F[:, 0] + r.normal(0, 1, n)
        for kind in ('ridge', 'baum'):
            p = R2.learn(F, y, year, kind); self.assertTrue(np.isnan(p[year < 2013]).all()); self.assertGreater(np.corrcoef(p[year >= 2013], y[year >= 2013])[0, 1], 0.3); z = y.copy(); z[year >= 2016] = r.normal(5, 1, (year >= 2016).sum()); q = R2.learn(F, z, year, kind); np.testing.assert_allclose(p[(year >= 2013) & (year <= 2016)], q[(year >= 2013) & (year <= 2016)])
if __name__ == '__main__': unittest.main()
