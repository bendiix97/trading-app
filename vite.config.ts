import { execSync } from 'node:child_process';
import { defineConfig } from 'vitest/config';
// Zeitpunkt des letzten Commits, nicht des Baus: Die App wird alle 30 Minuten neu gebaut, das ist noch keine neue Version.
const stand = () => { try { return Number(execSync('git log -1 --format=%ct', { encoding: 'utf8' })) * 1000 || 0; } catch { return 0; } };
// Relativer Pfad, damit die App unter jeder GitHub-Pages-Adresse läuft.
export default defineConfig({ base: './', define: { __STAND__: stand() }, test: { include: ['tests/**/*.test.ts'] } });
