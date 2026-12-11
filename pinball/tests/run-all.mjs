// Runs every automated test suite and prints a summary. Exit code 1 if any suite fails.
//   node tests/run-all.mjs          deterministic suites (engine, physics, rules, music, neon, ui)
//   node tests/run-all.mjs --qa     also the AI-played QA games on every table (slower)
import { spawnSync } from 'child_process';
import { fileURLToPath } from 'url';
import path from 'path';

const dir = path.dirname(fileURLToPath(import.meta.url));
const suites = [['engine.mjs'], ['physics.mjs'], ['rules.mjs'], ['music.mjs'], ['music-ui.cjs'], ['neon.mjs'], ['ui.cjs']];
if (process.argv.includes('--qa')) for (const t of ['dragon-castle', 'dragon-castle-classic', 'neon-grid', 'music-stage']) suites.push(['qa.mjs', t, '20']);

const results = [];
for (const [file, ...args] of suites) {
  const name = [file, ...args].join(' ');
  const t0 = Date.now();
  const r = spawnSync(process.execPath, [path.join(dir, file), ...args], { encoding: 'utf8', maxBuffer: 64 << 20 });
  const out = (r.stdout || '') + (r.stderr || '');
  const fails = out.split('\n').filter((l) => l.startsWith('FAIL'));
  const summary = out.match(/(\d+) passed, (\d+) failed/);
  let okRun = r.status === 0, qa = '';
  if (file === 'qa.mjs') { // qa only reports: a stuck / escaped / tunnelled ball is a failure here
    const n = (k) => Number((out.match(new RegExp(`"${k}": (\\d+)`)) || [])[1] ?? NaN);
    const v = { stuck: n('stuck'), escapes: n('escapes'), tunnels: n('tunnels') };
    if (!Object.values(v).every((x) => x === 0)) { okRun = false; fails.push(`FAIL qa ${JSON.stringify(v)}`); }
    qa = `stuck ${v.stuck} · escapes ${v.escapes} · tunnels ${v.tunnels}`;
  }
  results.push({ name, okRun, sec: ((Date.now() - t0) / 1000).toFixed(1), summary: summary ? summary[0] : qa || (okRun ? 'ok' : `exit ${r.status}`) });
  console.log(`${okRun ? 'PASS' : 'FAIL'}  ${name.padEnd(32)} ${results.at(-1).summary}  (${results.at(-1).sec} s)`);
  if (!okRun) { for (const l of fails) console.log('      ' + l); if (!fails.length) console.log(out.split('\n').slice(-15).map((l) => '      ' + l).join('\n')); }
}
const bad = results.filter((r) => !r.okRun);
console.log(`\n${results.length - bad.length}/${results.length} suites passed`);
process.exit(bad.length ? 1 : 0);
