// @ts-expect-error: Node-Baustein, die App selbst braucht keine Node-Typen
import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
// @ts-expect-error: siehe oben
import { tmpdir } from 'node:os';
import { afterEach, beforeEach, expect, it } from 'vitest';
// @ts-expect-error: Skript ohne Typen
import { check } from '../scripts/pruefe-oeffentlich.mjs';

let dir = '';
const put = (name: string, text = '{}') => { mkdirSync(`${dir}/${name}`.replace(/\/[^/]*$/, ''), { recursive: true }); writeFileSync(`${dir}/${name}`, text); };
beforeEach(() => { dir = mkdtempSync(`${tmpdir()}/app-`); for (const f of ['index.html', 'sw.js', 'manifest.webmanifest', 'data/pbd.json', 'data/termine.json', 'data/trend.json', 'assets/index-Ab_1-xyz.js', 'kerzen/btc-0.json']) put(f); });
afterEach(() => rmSync(dir, { recursive: true }));

it('lässt die fertige App durch', () => expect(check(dir)).toEqual({ bad: [], count: 8 }));
it('hält alles an, was nicht zur App gehört', () => {
  for (const f of ['SPEC.md', 'CLAUDE.md', 'assets/index-Ab_1-xyz.js.map', 'src/main.ts', '.git/config', 'tests/trendTrades.json', 'data/notiz.json']) { put(f); expect(check(dir).bad, f).toEqual([`${f}: gehört nicht zur fertigen App`]); rmSync(`${dir}/${f}`); }
  symlinkSync('/etc/hostname', `${dir}/theme.js`);
  expect(check(dir).bad).toHaveLength(1);
});
it('findet verbotene Inhalte in erlaubten Dateien', () => {
  for (const x of ['//# sourceMappingURL=a.js.map', 'https://claude.ai/code/x', 'siehe SPEC.md', 'https://github.com/bendiix97/x', '-----BEGIN PRIVATE KEY-----', 'jemand@beispiel.de', '/home/runner/work']) { put('assets/index-Ab_1-xyz.js', x); expect(check(dir).bad, x).toHaveLength(1); }
});
it('merkt, wenn etwas fehlt', () => { rmSync(`${dir}/data/trend.json`); expect(check(dir).bad).toEqual(['data/trend.json: fehlt']); });
