/**
 * Vercel entry: every /api/* request lands here and goes through the same
 * router the laptop runs (server/app.mjs). One function, no servers to keep
 * alive. Background loops do not exist here; due posts and the daily digest
 * run when a PMS tab polls their status endpoints.
 */
import { handle } from '../server/app.mjs';

export default function handler(req, res) {
  return handle(req, res);
}
