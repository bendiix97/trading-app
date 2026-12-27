// Prüft vor jedem Veröffentlichen, dass nur die fertige App nach außen geht. Aufruf: node scripts/pruefe-oeffentlich.mjs dist
import { lstatSync, readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

/** Nur diese Dateien dürfen hinaus. Alles andere hält das Veröffentlichen an. */
export const ALLOWED = [
  /^(index\.html|sw\.js|theme\.js|manifest\.webmanifest|lizenzen\.txt|\.nojekyll)$/, /^(apple-touch-icon|icon-192|icon-512)\.png$/,
  /^assets\/(index|chartView)-[\w-]+\.(js|css)$/, /^data\/(pbd|pbd-14|termine|trend)\.json$/,
  /^kerzen\/(index|(btc|eth|sol)-\d+)\.json$/, /^training\/(index|trend-[a-z0-9]+)\.json$/,
];
const NEEDED = ['index.html', 'sw.js', 'manifest.webmanifest', 'data/pbd.json', 'data/termine.json', 'data/trend.json'];
const FORBIDDEN = {
  'Quelltext-Karte': /sourceMappingURL|"sourcesContent"/, 'Hinweis auf Chats': /claude|anthropic|session_[A-Za-z0-9]{8}/i, 'Notizen': /SPEC\.md|CLAUDE\.md/,
  'Link zum Projekt': /github\.com\/bendiix97/i, 'Schlüssel': /PRIVATE KEY|gh[pousr]_[A-Za-z0-9]{20}|github_pat_/, 'Mailadresse': /[\w.+-]+@[\w-]+\.[a-z]{2,}/i, 'Pfad vom Bauen': /\/home\/(user|runner)\//,
};

export function check(dir) {
  const files = [], bad = [];
  const walk = (d) => { for (const n of readdirSync(d)) { const p = join(d, n), s = lstatSync(p); if (s.isDirectory()) walk(p); else files.push([relative(dir, p).replaceAll('\\', '/'), s.isFile(), p]); } };
  walk(dir);
  for (const [name, plain, path] of files) {
    if (!plain || !ALLOWED.some((r) => r.test(name))) { bad.push(`${name}: gehört nicht zur fertigen App`); continue; }
    if (name.endsWith('.png')) continue;
    const text = readFileSync(path, 'utf8');
    for (const [what, r] of Object.entries(FORBIDDEN)) if (r.test(text)) bad.push(`${name}: ${what}`);
  }
  for (const n of NEEDED) if (!files.some((f) => f[0] === n)) bad.push(`${n}: fehlt`);
  return { bad, count: files.length };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { bad, count } = check(process.argv[2] ?? 'dist');
  if (bad.length) { console.error(`Nicht veröffentlicht:\n${bad.join('\n')}`); process.exit(1); }
  console.log(`${count} Dateien geprüft, nur die fertige App.`);
}
