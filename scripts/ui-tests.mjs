// Runs the intercepted UI suites of one app against builds made now, never against a leftover dist folder.
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const suites = { admin: ['ui', 'admin-ui', 'flows-ui', 'coverage-ui'], user: ['auth-ui', 'flows-ui'] };
const app = process.argv[2];
if (!Object.hasOwn(suites, app)) throw new Error('Choose admin or user');
const cwd = fileURLToPath(new URL(`../apps/${app}/`, import.meta.url));
const output = mkdtempSync(join(tmpdir(), `fe-ui-${app}-`));
const run = (args, env) => {
  const result = spawnSync(process.execPath, args, { cwd, stdio: ['inherit', 'inherit', 'pipe'], encoding: 'utf8', env: { ...process.env, ...env } });
  if (result.error) throw result.error;
  process.stderr.write(result.stderr);
  // Show the cause on the run page, not only inside the log.
  if (result.status !== 0 && process.env.GITHUB_ACTIONS) console.log(`::error title=${args[0]}::${result.stderr.slice(0, 3000).replace(/%/g, '%25').replace(/\r/g, '').replace(/\n/g, '%0A')}`);
  if (result.status !== 0) throw new Error(`${args.join(' ')} failed with exit code ${result.status}`);
};
const build = feed => {
  const dist = join(output, 'live-' + feed);
  run(['node_modules/vite/bin/vite.js', 'build', '--outDir', dist], { VITE_API_BASE_URL: 'http://127.0.0.1:59999', VITE_LIVE_FEED: feed });
  return dist;
};
try {
  const env = { FE_FIXTURE_DIST: build('off') };
  if (app === 'user') env.FE_FIXTURE_DIST_LIVE = build('on');
  for (const suite of suites[app]) run([`tests/${suite}.mjs`], env);
} finally {
  rmSync(output, { recursive: true, force: true });
}
