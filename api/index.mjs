/**
 * Vercel entry: vercel.json rewrites every /api/* request to this one function
 * (the original path arrives as the `path` query parameter), and it goes
 * through the same router the laptop runs (server/app.mjs). One function, no
 * servers to keep alive. Background loops do not exist here; due posts and the
 * daily digest run when a PMS tab polls their status endpoints.
 */
import { handle } from '../server/app.mjs';

export default function handler(req, res) {
  const u = new URL(req.url, 'http://localhost');
  const segments = u.searchParams.getAll('path').flatMap((s) => s.split(/[,/]/)).filter((s) => s && !s.startsWith(':'));
  if (segments.length) {
    u.searchParams.delete('path');
    u.pathname = `/api/${segments.join('/')}`;
  }
  req.url = u.pathname + u.search;
  return handle(req, res);
}
