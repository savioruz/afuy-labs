// Checks on what a subagent wrote: first the source text (fast, with line numbers), then
// the file drawn in the real renderer.
import { spawnSync } from 'node:child_process';
import { config } from '../../shared/config.ts';
import { parseJson } from '../../shared/json.ts';
import type { FrameSize } from '../render/model.ts';
import { runTool } from '../render/service.ts';
import type { Problem } from './model.ts';
import { PROBE } from './repository.ts';

const PROBE_TIMEOUT_MS = 120_000;

const FORBIDDEN: [RegExp, string][] = [
  [/^\s*import\b|\bimport\s*\(/m, 'import is not available: everything a scene needs is on s (s.art, s.ease, s.text, …)'],
  [/\bMath\.random\b/, 'Math.random makes frames differ between render workers: use const next = s.rnd(seed)'],
  [
    /\b(?:Date\.now|performance\.now|new Date|requestAnimationFrame|setTimeout|setInterval)\b/,
    'the picture may depend only on s.t: no clocks or timers'
  ],
  [/\b(?:fetch|XMLHttpRequest)\s*\(|\bnew Image\b/, 'no loading: photos are ready through s.photo(key, …)'],
  [
    /\bgetElementById\b|\bquerySelector\b|\bgetContext\(\s*['"](?:webgl|webgpu)/,
    'draw on s.g only; use s.layer(w, h, paint) for offscreen art'
  ]
];

export function sourceProblems(code: string): Problem[] {
  const check = spawnSync(config.nodeBin, ['--input-type=module', '--check', '-'], { input: code, encoding: 'utf8', timeout: 15_000 });
  if (check.status !== 0) {
    const [where = '', ...rest] = check.stderr.trim().split('\n');
    const line = /:(\d+)$/.exec(where.trim())?.[1];
    const message = rest.find((row) => /Error:/.test(row)) ?? 'SyntaxError';
    return [{ fatal: true, text: `${message.trim()}${line ? ` at line ${line}: ${rest[0]?.trim() ?? ''}` : ''}` }];
  }
  return FORBIDDEN.filter(([pattern]) => pattern.test(code)).map(([, text]) => ({ fatal: true, text }));
}

/** Draw a scene, the art direction, or the whole film, and return the problems per part. */
export async function probe(
  projectDir: string,
  size: FrameSize,
  part: { scene: string } | 'art' | 'film',
  shouldAbort: () => boolean,
  shots?: { dir: string; times: number[] }
): Promise<Record<string, Problem[]>> {
  // Half resolution: the stage works in design units, so layout and checks stay the same.
  const half = (side: number) => Math.round(side / 4) * 2;
  const target = part === 'film' ? [] : part === 'art' ? ['--art'] : ['--scene', part.scene];
  const shotArgs = shots && typeof part === 'object' ? ['--shots', shots.dir, '--at', shots.times.join(',')] : [];
  const { code, out } = await runTool({
    cmd: config.nodeBin,
    args: [PROBE, projectDir, '--size', `${half(size.width)}x${half(size.height)}`, ...target, ...shotArgs],
    timeoutMs: PROBE_TIMEOUT_MS,
    shouldAbort
  });
  const report = /^PROBE (.+)$/m.exec(out)?.[1];
  if (code === 0 && report) return parseJson<Record<string, Problem[]>>(report, {});
  const reason = out.trim().split('\n').slice(-6).join('\n') || `exit ${code}`;
  return { [typeof part === 'object' ? part.scene : part]: [{ fatal: true, text: `the page did not load: ${reason}` }] };
}
