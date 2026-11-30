/**
 * `npm run dev`: start the site (Vite) and the Node API together, one command,
 * one terminal. Output from each is prefixed so you can tell them apart, and
 * Ctrl+C stops both. `npm run dev:web` / `npm run api` still run one at a time.
 */
import { spawn } from 'node:child_process';

// Both run on this same node binary, no shell: a shell would need the path
// quoted on Windows ("C:\Program Files\nodejs\node.exe").
const node = process.execPath;

const procs = [
  { name: 'web', color: '\x1b[33m', args: ['node_modules/vite/bin/vite.js'] },
  { name: 'api', color: '\x1b[36m', args: ['--env-file-if-exists=.env', 'server/summarize.mjs'] },
];

const children = procs.map((p) => {
  const child = spawn(node, p.args, { stdio: ['inherit', 'pipe', 'pipe'], env: process.env });
  const tag = `${p.color}[${p.name}]\x1b[0m `;
  const pipe = (stream, out) => {
    let buf = '';
    stream.on('data', (chunk) => {
      buf += chunk.toString();
      const lines = buf.split(/\r?\n/);
      buf = lines.pop();
      lines.forEach((l) => out.write(`${tag}${l}\n`));
    });
    stream.on('end', () => { if (buf) out.write(`${tag}${buf}\n`); });
  };
  pipe(child.stdout, process.stdout);
  pipe(child.stderr, process.stderr);
  child.on('exit', (code) => {
    process.stdout.write(`${tag}exited with code ${code}\n`);
    if (p.name === 'web') stopAll(code ?? 0); // the site closing ends the session; the API alone is no use
  });
  return child;
});

let stopping = false;
function stopAll(code = 0) {
  if (stopping) return;
  stopping = true;
  children.forEach((c) => { try { c.kill(); } catch { /* already gone */ } });
  setTimeout(() => process.exit(code), 300);
}
process.on('SIGINT', () => stopAll(0));
process.on('SIGTERM', () => stopAll(0));
