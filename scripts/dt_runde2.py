# Zweite Runde der freien Daytrading-Suche: acht Kombinationen und acht Lernmodelle. Regeln am Ende von SPEC.md, nicht ändern. Braucht numpy und lightgbm.
import datetime as dt
import numpy as np
import dt_kern as K

def combos(d, top=40):
    H, L, C, Q, F = (d[k] for k in 'HLCQF'); U = K.universe(d, top); sd = K.daily_sd(d); U &= np.isfinite(sd); sh = sd / np.sqrt(24); btc = d['coins'].index('BTCUSDT'); out = []
    with np.errstate(invalid='ignore'):
        m = K.mean(C, 480, 400)[:, btc]; bull, bear = (C[:, btc] > m)[:, None], (C[:, btc] < m)[:, None]; loud = Q > 3 * K.mean(Q, 168, 100); fund = K.rolling(F, 24)[0]
        up = lambda n: C > K.before(K.extreme(H, n * 24, np.fmax)); dn = lambda n: C < K.before(K.extreme(L, n * 24, np.fmin)); r4 = C / K.before(C, 4) - 1; lim = 6 * K.before(sh, 4)  # 3 Schwankungen × √4
        r7 = np.where(U, C / K.before(C, 168) - 1, np.nan); hi = np.sort(np.where(np.isfinite(r7), r7, -np.inf), 1)[:, [-min(5, r7.shape[1])]]; lo = np.sort(np.where(np.isfinite(r7), r7, np.inf), 1)[:, [min(5, r7.shape[1]) - 1]]
        pay, get = fund > 0.0009, fund < 0
        for name, a, b in (('Ausbruch+Umsatz+BTC', up(20) & loud & bull, dn(20) & loud & bear), ('Ausbruch gegen Funding', up(20) & get, dn(20) & pay), ('Umkehr gegen Funding', (r4 < -lim) & get, (r4 > lim) & pay), ('Stärkste brechen aus', up(3) & (r7 >= hi) & bull, dn(3) & (r7 <= lo) & bear)):
            for mask, side in ((a, 1), (b, -1)): out.append(dict(fam='Kombi', name=f'{name} {"L" if side > 0 else "S"} 24h', hold=24, S=np.where(mask & U, side, 0).astype(np.int8)))
    return out

def features(d):
    H, L, C, Q, B, F = (d[k] for k in 'HLCQBF'); T, N = C.shape; sd = K.daily_sd(d); btc = d['coins'].index('BTCUSDT'); U = K.universe(d); x = []; lr = np.log(C)
    with np.errstate(invalid='ignore', divide='ignore'):
        moves = [(lr - K.before(lr, n)) / (sd * np.sqrt(n / 24)) for n in (1, 4, 8, 24, 72, 168, 480)]; x += moves; x += [np.repeat(m[:, [btc]], N, 1) for m in moves]
        x += [(lr - np.log(K.extreme(H, 480, np.fmax))) / sd, (lr - np.log(K.extreme(L, 480, np.fmin))) / sd]
        base, tk = K.mean(Q, 720, 480), K.rolling(B, 720, 480)[0] / K.rolling(Q, 720, 480)[0]
        for n in (4, 24): x += [np.log(K.mean(Q, n, n // 2) / base), K.rolling(B, n, n // 2)[0] / K.rolling(Q, n, n // 2)[0] - tk]
        f1, f7 = K.rolling(F, 24)[0], K.rolling(F, 168)[0]; x += [f1 * 1000, f7 * 1000]
        r = lr - K.before(lr); x += [np.log(K.std(r, 24, 20) * np.sqrt(24) / sd), np.log(sd), np.log(base)]
        ok = lambda v: U & np.isfinite(v); row = lambda v: np.repeat((np.where(ok(v), v, 0).sum(1) / np.where(ok(v).any(1), ok(v).sum(1), np.nan))[:, None], N, 1); above = np.where(np.isfinite(C), C > K.mean(C, 480, 400), np.nan); x += [row(above), row(f1 * 1000), row(moves[3])]
        clock = np.arange(T) + d['t0'] // 3600; hour, wd = clock % 24, (clock // 24 + 3) % 7; x += [np.repeat(v[:, None], N, 1) for v in (np.sin(hour * np.pi / 12), np.cos(hour * np.pi / 12), *(np.where(wd == k, 1.0, 0.0) for k in range(7)))]
    return np.stack(x, -1), U & np.isfinite(sd), sd

def models(d, start, stop):
    """start, stop: Jahr und Monat (Quartalsbeginn). Handelt von start bis vor stop."""
    import lightgbm as lgb
    X, U, sd = features(d); C, O = d['C'], d['O']; T = len(C); clock = np.arange(T) + d['t0'] // 3600; btc = np.array([c in K.MAJOR for c in d['coins']]); out = []
    index = lambda y, m: int(dt.datetime(y, m, 1, tzinfo=dt.timezone.utc).timestamp()) // 3600 - d['t0'] // 3600
    for hold in (8, 24):
        t, c = np.nonzero(U & ((clock + 1) % hold == 0)[:, None]); t, c = t[t >= 720], c[t >= 720]; x = np.clip(np.nan_to_num(X[t, c], nan=0, posinf=0, neginf=0), -20, 20)
        y = np.full(len(t), np.nan); ok = t + hold < T; y[ok] = (C[t[ok] + hold, c[ok]] / O[t[ok] + 1, c[ok]] - 1) / sd[t[ok], c[ok]]; y = np.clip(y, -4, 4); pred = {'Ridge': np.full(len(t), np.nan), 'Bäume': np.full(len(t), np.nan)}
        q = start
        while q != stop:
            nxt = (q[0] + (q[1] == 10), 1 if q[1] == 10 else q[1] + 3); a, b = index(*q), index(*nxt); fit = (t + hold + 1 <= a - 1) & np.isfinite(y); use = (t + 1 >= a) & (t + 1 < b)  # Ergebnis stand vor der ersten Entscheidung fest
            m, s = x[fit].mean(0), x[fit].std(0) + 1e-9; z = lambda v: np.clip((v - m) / s, -5, 5); G = z(x[fit]); g = y[fit]; w = np.linalg.solve(G.T @ G / len(G) + 0.1 * np.eye(G.shape[1]), G.T @ (g - g.mean()) / len(G)); pred['Ridge'][use] = z(x[use]) @ w + g.mean()
            tree = lgb.train(dict(objective='l2', num_leaves=15, learning_rate=0.03, min_data_in_leaf=500, feature_fraction=0.5, bagging_fraction=0.5, bagging_freq=1, lambda_l2=10, seed=1, deterministic=True, force_row_wise=True, num_threads=4, verbose=-1), lgb.Dataset(x[fit], g), 200); pred['Bäume'][use] = tree.predict(x[use]); q = nxt
        fee = 2 * np.where(btc, 0.0007, 0.001)[c] / sd[t, c]
        for name, p in pred.items():
            for k in (1, 2):
                S = np.zeros(C.shape, np.int8); go = np.flatnonzero(np.abs(np.nan_to_num(p)) > k * fee); go = go[np.lexsort((-np.abs(p[go]), t[go]))]; rank = np.arange(len(go)) - np.searchsorted(t[go], t[go]); go = go[rank < 5]; S[t[go], c[go]] = np.sign(p[go]); out.append(dict(fam='Modell', name=f'{name} >{k}x Kosten L+S {hold}h', hold=hold, S=S))
    return out
