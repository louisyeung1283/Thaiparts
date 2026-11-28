import { spawnSync } from 'node:child_process';
import { existsSync, renameSync, rmSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const input = process.argv[2];
if (!input || !existsSync(input)) {
  console.error('Usage: node scripts/render-demo.mjs "path/to/thaipartsdemo.mp3"');
  process.exit(1);
}

// Source start/end in the approved Carolyn take, screen cue in ms, spoken duration in seconds.
const cues = [
  [0, 9.18, 220, 8.2347],
  [9.18, 15.24, 9413, 6.272],
  [15.24, 21.66, 16635, 6.4],
  [21.66, 28.22, 23987, 6.3787],
  [28.22, 35.64, 31330, 6.912],
  [35.64, 40.36, 39205, 4.8],
  [40.36, 51.32, 44957, 10.6667],
  [51.32, 57.08, 56582, 5.3973],
  [57.08, 65.32, 62933, 7.936],
  [65.32, 73.04, 71833, 7.6587],
];

function run(tool, args) {
  const exe = process.env.FFMPEG_BIN ? path.join(process.env.FFMPEG_BIN, tool) : tool;
  const result = spawnSync(exe, args, { encoding: 'utf8' });
  if (result.error || result.status !== 0) throw new Error(result.error?.message || result.stderr);
  return result.stdout.trim();
}

function duration(file) {
  return Number(run('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', file]));
}

const video = path.join(root, 'demo', 'thaipartsdemo.mp4');
const output = path.join(root, 'outputs', 'thaipartsdemo.mp4');
const staged = path.join(root, 'outputs', randomUUID() + '.mp4');
try {
  if (Math.abs(duration(input) - 73.04) > 0.35) throw new Error('Use the 73-second Carolyn take for this edit.');
  const filters = cues.map(([start, end, cue, span], i) =>
    `[1:a]atrim=start=${start}:end=${end},asetpts=PTS-STARTPTS,atempo=${(end-start)/span},aresample=44100,apad,atrim=duration=${span},adelay=${cue}:all=1[v${i}]`);
  filters.push(cues.map((_, i) => `[v${i}]`).join('') +
    `amix=inputs=${cues.length}:normalize=0,loudnorm=I=-21:TP=-2:LRA=7,aresample=44100,pan=stereo|c0=c0|c1=c0[voice]`);
  filters.push('[0:a][voice]amix=inputs=2:duration=first:normalize=0,alimiter=limit=0.95:level=false:latency=true[a]');
  run('ffmpeg', ['-v','error','-i',video,'-i',input,'-filter_complex',filters.join(';'),
    '-map','0:v:0','-map','[a]','-map','0:s:0','-map_metadata','0','-map_chapters','0',
    '-c:v','copy','-c:s','copy','-c:a','aac','-b:a','192k','-metadata:s:a:0','language=eng',
    '-movflags','+faststart',staged]);
  if (Math.abs(duration(staged) - duration(video)) > 0.05) throw new Error('Output duration mismatch.');
  run('ffmpeg', ['-v','error','-xerror','-i',staged,'-f','null','-']);
  renameSync(staged, output);
  console.log(output);
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
} finally {
  rmSync(staged, { force: true });
}
