import { spawnSync } from 'node:child_process';

for (const args of [
  ['node_modules/@tauri-apps/cli/tauri.js', 'icon', 'src-tauri/app-icon.svg'],
  ['node_modules/@tauri-apps/cli/tauri.js', 'build', '--verbose', ...process.argv.slice(2)]
]) {
  const result = spawnSync(process.execPath, args, { stdio: 'inherit' });
  if (result.error) throw result.error;
  if (result.status !== 0) process.exit(result.status ?? 1);
}
