# Holt Minutenkerzen des Nasdaq 100 (NSXUSD, ohne Umsatz) von histdata.com für Tests, nicht Teil der App. Zeiten dort: New Yorker Ortszeit mit Sommerzeit. Die Seite beschreibt es anders (UTC−5), aber nur so passt der Börsenstart (geprüft 2010 bis 2019).
# python3 scripts/nq-holen.py <Ordner> <von Jahr> <bis Jahr> [Monate des letzten Jahres]   Schreibt <Ordner>/<Jahr>.npy: Unixzeit, Eröffnung, Hoch, Tief, Schluss. Spätere Jahre werden nie angefragt.
import io, os, re, sys, time, urllib.parse, urllib.request, zipfile
import datetime as dt, numpy as np
from zoneinfo import ZoneInfo
NY = ZoneInfo('America/New_York')
OUT, A, Z = sys.argv[1], int(sys.argv[2]), int(sys.argv[3]); MONTHS = int(sys.argv[4]) if len(sys.argv) > 4 else 0
AGENT = {'User-Agent': 'Mozilla/5.0'}
def part(y, m=None):
    page = f'https://www.histdata.com/download-free-forex-historical-data/?/ascii/1-minute-bar-quotes/nsxusd/{y}' + (f'/{m}' if m else '')
    for k in range(6):
        try:
            html = urllib.request.urlopen(urllib.request.Request(page, headers=AGENT), timeout=60).read().decode(); form = html.split('id="file_down"')[1].split('</form>')[0]
            data = dict(re.findall(r'name="(\w+)"[^>]*value="([^"]*)"', form)); raw = urllib.request.urlopen(urllib.request.Request('https://www.histdata.com/get.php', urllib.parse.urlencode(data).encode(), {**AGENT, 'Referer': page}), timeout=120).read()
            z = zipfile.ZipFile(io.BytesIO(raw)); return z.read([n for n in z.namelist() if n.endswith('.csv')][0]).decode().splitlines()
        except Exception as e: err = e; time.sleep(2 * (k + 1))
    raise RuntimeError(f'{page}: {err}')
os.makedirs(OUT, exist_ok=True)
for y in range(A, Z + 1):
    path = f'{OUT}/{y}.npy'
    if os.path.exists(path): continue
    lines = sum((part(y, m) for m in range(1, MONTHS + 1)), []) if MONTHS and y == Z else part(y); rows = []
    for l in lines:
        t, o, h, lo, c = l.split(';')[:5]; rows.append((dt.datetime(int(t[:4]), int(t[4:6]), int(t[6:8]), int(t[9:11]), int(t[11:13]), tzinfo=NY).timestamp(), float(o), float(h), float(lo), float(c)))
    x = np.array(rows); x = x[np.unique(x[:, 0], return_index=True)[1]]; np.save(path, x); print(y, len(lines), len(x), flush=True); time.sleep(1)
