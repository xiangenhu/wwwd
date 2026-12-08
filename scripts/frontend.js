import { spawn } from 'node:child_process';
import { build, context } from 'esbuild';

const options = {
  entryPoints: { app: 'frontend/main.jsx' },
  outdir: 'public/assets',
  assetNames: '[name]-[hash]',
  bundle: true,
  splitting: true,
  format: 'esm',
  jsx: 'automatic',
  minify: true,
};

if (process.argv.includes('--watch')) {
  const frontend = await context(options);
  try {
    await frontend.rebuild();
    await frontend.watch();
    const server = spawn(process.execPath, ['--watch', 'server.js'], { stdio: 'inherit' });
    const signal = (name) => server.kill(name);
    process.once('SIGINT', signal);
    process.once('SIGTERM', signal);
    try {
      process.exitCode = await new Promise((resolve, reject) => {
        server.once('error', reject);
        server.once('exit', (code) => resolve(code ?? 0));
      });
    } finally {
      process.removeListener('SIGINT', signal);
      process.removeListener('SIGTERM', signal);
    }
  } finally {
    await frontend.dispose();
  }
} else {
  await build(options);
}
