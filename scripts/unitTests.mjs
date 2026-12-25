// Tests unitaires : tous les *.test.* sauf ceux qui demandent les émulateurs Firebase.
import { spawnSync } from 'node:child_process';
import { readdirSync } from 'node:fs';
import { join } from 'node:path';

const walk = folder => readdirSync(folder, { withFileTypes: true }).flatMap(entry => {
  if (entry.name === 'node_modules') return [];
  const path = join(folder, entry.name);
  return entry.isDirectory() ? walk(path) : [path];
});
const files = ['src', 'functions', 'scripts'].flatMap(walk)
  .filter(path => /\.test\.(js|mjs|cjs)$/.test(path) && !/\.(emulator|rules)\.test\./.test(path));
const { status } = spawnSync(process.execPath, ['--test', ...files], { stdio: 'inherit' });
process.exit(status ?? 1);
