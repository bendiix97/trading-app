# Holt Minutenkerzen vieler Märkte (ohne Umsatz) von histdata.com für Tests, nicht Teil der App. Zeiten dort: New Yorker Ortszeit mit Sommerzeit, wie beim Nasdaq geprüft.
# python3 scripts/breit-holen.py <Ordner> <von Jahr> <bis Jahr> <Markt,Markt,…> [--ende]   Schreibt <Ordner>/<Markt>/<Jahr>.npy: Unixzeit, Eröffnung, Hoch, Tief, Schluss.
# Ab 2020 gesperrt, bis die Regeln der Endprüfung feststehen (--ende). Nasdaq und S&P 500 bleiben ab 2020 immer zu (Entscheidung vom 27.12.2026; der S&P 500 läuft fast gleich und würde sie umgehen).
import datetime as dt, io, os, re, sys, time, urllib.parse, urllib.request, zipfile
from concurrent.futures import ThreadPoolExecutor
from zoneinfo import ZoneInfo
import numpy as np
NY = ZoneInfo('America/New_York'); AGENT = {'User-Agent': 'Mozilla/5.0'}; SEALED, NEVER, MONTHS = 2020, ('NSXUSD', 'SPXUSD'), {2026: 11}
def parse(lines):
    rows = []
    for l in lines:
        t, o, h, lo, c = l.split(';')[:5]; rows.append((dt.datetime(int(t[:4]), int(t[4:6]), int(t[6:8]), int(t[9:11]), int(t[11:13]), tzinfo=NY).timestamp(), float(o), float(h), float(lo), float(c)))
    x = np.array(rows); return x[np.unique(x[:, 0], return_index=True)[1]]
def part(market, y, m=None):
    page = f'https://www.histdata.com/download-free-forex-historical-data/?/ascii/1-minute-bar-quotes/{market.lower()}/{y}' + (f'/{m}' if m else '')
    for k in range(7):
        try:
            html = urllib.request.urlopen(urllib.request.Request(page, headers=AGENT), timeout=60).read().decode(); form = html.split('id="file_down"')[1].split('</form>')[0]
            data = dict(re.findall(r'name="(\w+)"[^>]*value="([^"]*)"', form)); raw = urllib.request.urlopen(urllib.request.Request('https://www.histdata.com/get.php', urllib.parse.urlencode(data).encode(), {**AGENT, 'Referer': page}), timeout=120).read()
            z = zipfile.ZipFile(io.BytesIO(raw)); return z.read([n for n in z.namelist() if n.endswith('.csv')][0]).decode().splitlines()
        except Exception as e: err = e; time.sleep(3 * (k + 1))
    raise RuntimeError(f'{page}: {err}')
def main(args):
    end = '--ende' in args; out, a, z, markets = [q for q in args if q != '--ende']; a, z = int(a), int(z); markets = markets.split(',')
    if z >= SEALED and not end: sys.exit(f'Ab {SEALED} sind die Daten gesperrt.')
    if z >= SEALED and set(markets) & set(NEVER): sys.exit(f'{NEVER} bleiben ab {SEALED} zu.')
    def one(job):
        market, y = job; path = f'{out}/{market}/{y}.npy'
        if os.path.exists(path): return
        try: x = parse(sum((part(market, y, m) for m in range(1, MONTHS[y] + 1)), []) if y in MONTHS else part(market, y))
        except Exception as e: return f'{market} {y}: {e}'
        os.makedirs(os.path.dirname(path), exist_ok=True); np.save(path, x)
    with ThreadPoolExecutor(6) as pool: bad = [q for q in pool.map(one, [(m, y) for y in range(a, z + 1) for m in markets]) if q]
    if bad: sys.exit('Nicht geladen:\n' + '\n'.join(bad))
    print('fertig')
if __name__ == '__main__': main(sys.argv[1:])
