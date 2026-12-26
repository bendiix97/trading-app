import { defineConfig } from 'vitest/config';
// Relativer Pfad, damit die App unter jeder GitHub-Pages-Adresse läuft.
export default defineConfig({ base: './', test: { include: ['tests/**/*.test.ts'] } });
