import path from 'node:path';

const root = path.resolve(process.env.STUDIO_ROOT ?? process.cwd());
const abs = (p: string) => (path.isAbsolute(p) ? p : path.resolve(root, p));

export const config = {
  root,
  dataDir: abs(process.env.STUDIO_DATA ?? 'data'),
  dbPath: abs(process.env.STUDIO_DB ?? path.join(process.env.STUDIO_DATA ?? 'data', 'studio.db')),
  lemoDir: abs(process.env.LEMO_DIR ?? 'vendor/lemo-opuscar'),
  ffmpegDir: process.env.FFMPEG_DIR ? abs(process.env.FFMPEG_DIR) : '',
  secretKeyPath: abs(process.env.STUDIO_SECRET_KEY_FILE ?? 'data/secret.key'),
  nodeBin: process.env.STUDIO_NODE ?? 'node',
  pythonBin: process.env.STUDIO_PYTHON ?? 'python3',
};

export const paths = {
  styles: path.join(config.dataDir, 'styles'),
  jobs: path.join(config.dataDir, 'jobs'),
  videos: path.join(config.dataDir, 'videos'),
  channels: path.join(config.dataDir, 'channels'),
};

/** Store paths relative to the data folder so the database moves with its assets. */
export const toDataRef = (p: string) => path.relative(config.dataDir, p).split(path.sep).join('/');
export const jobDir = (jobId: number) => path.join(paths.jobs, String(jobId));
export const videoDir = (videoId: number) => path.join(paths.videos, String(videoId));
export const envWithFfmpeg = () => ({
  ...process.env,
  PATH: [config.ffmpegDir, process.env.PATH].filter(Boolean).join(path.delimiter)
});
