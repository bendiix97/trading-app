# python3 tests/nq_test.py   Prüft scripts/nq-test.py mit künstlichen Tagen.
import importlib.util, os, unittest
import numpy as np
P = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'scripts', 'nq-test.py'); s = importlib.util.spec_from_file_location('nq', P); N = importlib.util.module_from_spec(s); s.loader.exec_module(N)
M = lambda h, m=0: (h - 9) * 60 + m - 30  # Minute seit 9:30

def days(n=30, last=None):
    """Ruhige Tage: Kurs 100, um 11 Uhr einmal Hoch 101 und Tief 99 (ATR 2). Am letzten Tag gilt last[Minute] als Schluss der Minute."""
    x = np.full((n, 390, 4), 100.0); x[:, M(11), 1], x[:, M(11), 2] = 101, 99
    if last is not None:
        c = np.array([last(i) for i in range(390)], float); o = np.concatenate([[last(-1)], c[:-1]]); x[-1] = np.stack([o, np.maximum(o, c), np.minimum(o, c), c], 1)
    return x
def go(rule, last, **k): x = days(last=last); return [t for t in N.play(rule, x, N.prepare(x), **k) if t['day'] == len(x) - 1]

class Nasdaq(unittest.TestCase):
    def test_erste_fuenf_minuten(self):
        t, = go(1, lambda i: 100 if i < 2 else 101 if i < 100 else 103); self.assertEqual((t['side'], t['i'], t['entry'], t['stop'], t['price'], t['how']), (1, 5, 101, 100, 103, 'time'))
        t, = go(1, lambda i: 100 if i < 2 else 99 if i < 50 else 100.5); self.assertEqual((t['side'], t['price'], t['how']), (-1, 100, 'stop'))
        t, = go(1, lambda i: 100 if i < 2 else 101 if i < 100 else 112); self.assertEqual((t['price'], t['how']), (111, 'target'))
        self.assertEqual(go(1, lambda i: 100), [])
    def test_stop_vor_ziel_und_sprung(self):
        x = days(last=lambda i: 100 if i < 2 else 101); x[-1, 50] = [101, 120, 90, 101]; t = N.play(1, x, N.prepare(x))[-1]; self.assertEqual((t['price'], t['how']), (100, 'stop'))
        x[-1, 50] = [95, 120, 90, 101]; self.assertEqual(N.play(1, x, N.prepare(x))[-1]['price'], 95)
    def test_ueblicher_bereich(self):
        # mittlere Bewegung ist 0, Bereich also genau 100. Um 10:00 darüber: Long. Um 12:00 wieder darunter: Ausstieg und Short.
        t = go(2, lambda i: 100 if i < 20 else 102 if i < M(11, 45) else 99); self.assertEqual([(a['side'], a['i'], a['entry'], a['price']) for a in t], [(1, M(10), 102, 99), (-1, M(12), 99, 99)])
        self.assertEqual([a['i'] for a in go(2, lambda i: 100 if i < M(10) else 102)], [M(10, 30)])  # erst nach dem Schluss der Minute 9:59 bekannt
        t = go(2, lambda i: 100 if i < 20 else 104 if i < M(12, 15) else 101); self.assertEqual((t[0]['i'], t[0]['until']), (M(10), M(12, 30)))  # noch über dem Bereich, aber unter dem Durchschnitt
    def test_ueblicher_bereich_nutzt_14_tage_davor(self):
        x = days(last=lambda i: 100 if i < 20 else 102); x[-15:-1, M(9, 59), 3] = 103; self.assertEqual([t['i'] for t in N.play(2, x, N.prepare(x)) if t['day'] == 29], [M(10, 30)])
    def test_letzte_halbe_stunde(self):
        t, = go(3, lambda i: 101 if i < M(15, 30) else 102); self.assertEqual((t['side'], t['i'], t['entry'], t['price']), (1, M(15, 30), 101, 102))
        t, = go(3, lambda i: 99 if i < M(10) else 105); self.assertEqual(t['side'], -1)
    def test_erste_stunde(self):
        f = lambda i: 101 if i == 10 else 99 if i == 30 else 100 if i < M(11, 5) else 102; t, = go(4, f); self.assertEqual((t['side'], t['i'], t['stop']), (1, M(11, 15), 99))
        self.assertEqual(go(4, lambda i: f(i) if i < M(11) else 100 if i < M(14, 50) else 102)[0]['i'], M(15)); self.assertEqual(go(4, lambda i: f(i) if i < M(11) else 100 if i < M(15) else 102), [])
    def test_tagesrichtung(self):
        t, = go(5, lambda i: 100 if i < 60 else 98.5); self.assertEqual((t['side'], t['i']), (-1, M(12))); self.assertAlmostEqual(t['stop'], 99.5); self.assertEqual(go(5, lambda i: 100 if i < 60 else 99.1), []); self.assertEqual(go(5, lambda i: 100 if i < M(12) else 98), [])
    def test_luecke(self):
        t, = go(6, lambda i: 102 if i < 60 else 99); self.assertEqual((t['side'], t['i'], t['price'], t['how']), (-1, 5, 100, 'target')); self.assertAlmostEqual(t['stop'], 103)
        self.assertEqual(go(6, lambda i: 100.9), [])
    def test_kosten(self):
        t = dict(side=1, entry=100.0, price=101.0); self.assertAlmostEqual(N.net(t, 0.0002), 0.01 - 0.0002 * 2.01); self.assertAlmostEqual(N.net({**t, 'side': -1}, 0.0002), -0.01 - 0.0002 * 2.01)
    def test_kein_blick_in_die_zukunft(self):
        r = np.random.default_rng(4); g = np.zeros(300 * 390); g[::390] = r.normal(0, 0.03, 300); c = 100 * np.exp(np.cumsum(r.normal(0, 0.001, 300 * 390) + g)); o = np.concatenate([[100], c[:-1]]) * np.exp(g); x = np.stack([o, np.maximum(o, c) * 1.0002, np.minimum(o, c) * 0.9998, c], 1).reshape(300, 390, 4)
        for rule in range(1, 7):
            all_ = N.play(rule, x, N.prepare(x)); self.assertGreater(len(all_), 5, rule)
            for t in all_[:: max(1, len(all_) // 8)]:
                y = x.copy(); y[t['day'], t['i']:, 1:] *= 1.3; y[t['day'], t['i'] + 1:, 0] *= 1.3; y[t['day'] + 1:] *= 0.7
                same = [q for q in N.play(rule, y, N.prepare(y)) if (q['day'], q['i']) == (t['day'], t['i'])]; self.assertEqual([(q['side'], q['entry'], q.get('stop')) for q in same], [(t['side'], t['entry'], t.get('stop'))], rule)
if __name__ == '__main__': unittest.main()
