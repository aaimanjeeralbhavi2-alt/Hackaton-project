import { spawn } from 'node:child_process';
import process from 'node:process';

const isWin = process.platform === 'win32';
const npmCmd = isWin ? 'npm.cmd' : 'npm';

const server = spawn(process.execPath, ['server/index.js'], {
  stdio: 'inherit',
  env: { ...process.env, NODE_ENV: 'development' },
});

const client = spawn(npmCmd, ['run', 'dev:client'], {
  stdio: 'inherit',
  shell: isWin,
  env: { ...process.env },
});

function shutdown(code = 0) {
  try { server.kill('SIGTERM'); } catch {}
  try { client.kill('SIGTERM'); } catch {}
  process.exit(code);
}

process.on('SIGINT', () => shutdown(0));
process.on('SIGTERM', () => shutdown(0));

server.on('exit', (code) => {
  if (code && code !== 0) shutdown(code);
});
client.on('exit', (code) => {
  if (code && code !== 0) shutdown(code);
});
