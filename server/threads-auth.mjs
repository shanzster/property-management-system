/**
 * One-time Threads login. Prints the authorize link, takes the redirect URL you
 * land on, exchanges the code for a 60-day token and prints the two .env lines.
 *
 *   npm run threads:token
 *
 * Needs THREADS_APP_ID and THREADS_APP_SECRET in .env (Meta developer app with
 * the "Threads API" use case; add https://localhost:8789/callback to its
 * redirect URIs). Refresh the token before it expires with:
 *   npm run threads:token -- --refresh
 */
import readline from 'node:readline/promises';
import { stdin, stdout } from 'node:process';

const APP_ID = (process.env.THREADS_APP_ID || '').trim();
const APP_SECRET = (process.env.THREADS_APP_SECRET || '').trim();
const REDIRECT = process.env.THREADS_REDIRECT_URI || 'https://localhost:8789/callback';
const SCOPES = 'threads_basic,threads_content_publish';

async function getJson(url, init) {
  const r = await fetch(url, init);
  const data = await r.json().catch(() => ({}));
  if (!r.ok || data.error) throw new Error(data.error?.message ?? data.error_message ?? `${r.status} ${r.statusText}`);
  return data;
}

async function main() {
  if (process.argv.includes('--refresh')) {
    const token = (process.env.THREADS_ACCESS_TOKEN || '').trim();
    if (!token) throw new Error('THREADS_ACCESS_TOKEN is empty, nothing to refresh.');
    const data = await getJson(`https://graph.threads.net/refresh_access_token?grant_type=th_refresh_token&access_token=${encodeURIComponent(token)}`);
    console.log(`\nTHREADS_ACCESS_TOKEN=${data.access_token}\n(valid ${Math.round(data.expires_in / 86400)} days)`);
    return;
  }
  if (!APP_ID || !APP_SECRET) throw new Error('Put THREADS_APP_ID and THREADS_APP_SECRET in .env first.');

  const authUrl = `https://threads.net/oauth/authorize?client_id=${APP_ID}&redirect_uri=${encodeURIComponent(REDIRECT)}&scope=${SCOPES}&response_type=code`;
  console.log('\n1. Open this link, log in as the Nirvana Stays Threads account and approve:\n');
  console.log(authUrl);
  console.log(`\n2. The browser lands on ${REDIRECT}?code=... (the page itself may not load; that is fine).`);
  const rl = readline.createInterface({ input: stdin, output: stdout });
  const pasted = (await rl.question('\n3. Paste that full URL (or just the code) here: ')).trim();
  rl.close();
  let code = pasted;
  try { code = new URL(pasted).searchParams.get('code') ?? pasted; } catch { /* a bare code */ }
  code = code.replace(/#_$/, '');

  const short = await getJson('https://graph.threads.net/oauth/access_token', {
    method: 'POST',
    body: new URLSearchParams({ client_id: APP_ID, client_secret: APP_SECRET, grant_type: 'authorization_code', redirect_uri: REDIRECT, code }),
  });
  const long = await getJson(`https://graph.threads.net/access_token?grant_type=th_exchange_token&client_secret=${APP_SECRET}&access_token=${short.access_token}`);
  const me = await getJson(`https://graph.threads.net/v1.0/me?fields=id,username&access_token=${long.access_token}`);

  console.log(`\nConnected as @${me.username}. Add these to .env and restart npm run api:\n`);
  console.log(`THREADS_USER_ID=${me.id}`);
  console.log(`THREADS_ACCESS_TOKEN=${long.access_token}`);
  console.log(`\n(valid ${Math.round(long.expires_in / 86400)} days; refresh with: npm run threads:token -- --refresh)`);
}

main().catch((err) => {
  console.error(`\n${err.message}`);
  process.exit(1);
});
