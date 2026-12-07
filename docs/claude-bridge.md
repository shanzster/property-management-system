# Claude bridge: connecting Claude Code to the Nirvana Stays command center

How Claude Code, running on a laptop, talks to the PMS at
https://property-management-system-ecru.vercel.app/ in both directions. The team types to Claude
inside the PMS; Claude answers inside the PMS. No browser extension, no proxy, no cloud agent.

This is the same pattern the Reels Editing Engine uses for its visual editor, with Firestore
standing in for the engine's local files, because the PMS already lives in Firestore and is hosted
on Vercel where nothing can reach the laptop.

## 1. The idea in one picture

```
   browser (PMS page)                 Firestore                       laptop
   ───────────────────                ─────────                       ──────
   @claude in team chat  ──write──▶  claudeTasks/{id}  ◀──listen──  scripts/claude-wait.mjs
                                      status: "sent"                   (blocks, then prints, exits)
                                                                             │
                                                                   Claude Code reads the output,
                                                                   does the work, then runs
                                                                             │
   chat shows Claude's   ◀──live───  chatMessages/{id}  ◀──write──  scripts/claude-reply.mjs
   answer as a card                   author "Claude"               and starts claude-wait again
```

Three parts, nothing clever in any of them:

1. **The page writes a task.** A message that calls `@claude` in the team chat is copied into a
   new Firestore collection, `claudeTasks`, with `status: "sent"`. The page already writes to
   Firestore through `src/data/store.js`, so this is one more store.
2. **Claude long-polls Firestore.** Claude Code runs `node scripts/claude-wait.mjs` in the
   background and leaves it running. The script holds a Firestore `onSnapshot` listener on
   `claudeTasks where status == "sent"`. The moment a task lands it marks it `has`, prints it and
   exits. Claude Code is notified when a background command exits, reads the printed task, does
   the work, and starts the script again. That exit-and-restart loop is the whole connection.
3. **Claude writes back.** `node scripts/claude-reply.mjs <taskId> "<text>"` sets the task to
   `done` with the reply, and posts the same text into the channel as a `chatMessages` doc with
   `kind: "claude"`. The page already listens live on `chatMessages`, so the answer appears in the
   chat without a refresh.

Why not an HTTP endpoint on Vercel that calls Claude? The PMS already does that for the newsletter
summarizer and the daily chat digest (`server/chatdigest.mjs`), and it is the right tool for a
fixed job with a fixed prompt. The bridge is for the other kind of ask: "pull the October
occupancy into a sheet", "fix the calendar bug Sean hit", "draft the Klaviyo flow for the ski
weekend". Those need Claude Code with the repo, the terminal and the laptop's files, and the laptop
cannot be reached from the internet. So the laptop does the reaching: it listens to Firestore.

## 2. What the page needs

### 2a. A `claudeTasks` store

`src/data/claudeStore.js`, built with `createStore` like every other store:

```js
// claudeTasks  one doc per ask { id, text, channel, authorId, author, at, status, reply, repliedAt }
// status: "sent" (waiting) -> "has" (Claude took it) -> "done" (reply written) | "dropped"
export const tasks = createStore({
  col: 'claudeTasks',
  key: 'nirvana:claude-tasks',
  version: 1,
  hydrate: (t) => ({ ...t, at: new Date(t.at), repliedAt: t.repliedAt ? new Date(t.repliedAt) : null }),
  serialize: (t) => ({ ...t, at: t.at.toISOString(), repliedAt: t.repliedAt?.toISOString() ?? null }),
  sort: (a, b) => b.at - a.at,
  order: { field: 'at', dir: 'desc' },
  max: 200,
});

export function askClaude({ text, channel, member }) {
  return tasks.set({ id: newId('ct'), text: text.trim().slice(0, 4000), channel, authorId: member.id,
                     author: member.name, at: new Date(), status: 'sent', reply: null, repliedAt: null });
}
```

### 2b. The trigger in team chat

In `sendMessage` (`src/data/chatStore.js`), after the message is stored: if the text matches
`/@claude\b/i`, also call `askClaude` with the same text and channel. Add `claude` to `ALIASES`
so `mentions()` keeps working. Nothing else in the chat changes.

Optional, later: a small "Claude is on it" line under the message while `status` is `has`, and
`kind: 'claude'` rendered as its own card in `ChatCard` (the chat already has `system`,
`approval` and `summary` kinds; this is a fourth). Until then Claude's reply shows as a normal
message from author "Claude", which is fine.

### 2c. Firestore rules

The two scripts below sign in with the web SDK and the public `VITE_FIREBASE_*` config, exactly
as `server/chatdigest.mjs` and `server/scheduler.mjs` do today. Whatever rule lets those write
`chatMessages` must also cover `claudeTasks`. If the rules are open to the web config, nothing to
do. If they check auth, give the scripts the same sign-in the server uses.

## 3. What the laptop needs

Two scripts in `scripts/`, both reading `.env` the way `npm run api` does
(`node --env-file-if-exists=.env`). They reuse the `fb` config block from `server/chatdigest.mjs`.

### 3a. `scripts/claude-wait.mjs`: block until there is work

```js
// Waits for the next claudeTasks doc with status "sent", claims it, prints it, exits.
// Exit 0 + printed task  = do it, then start me again.
// "WAIT: nothing new"     = quiet for 55 minutes; start me again.
// Prints exactly one task per run so two never get mixed up.
import { getApps, initializeApp } from 'firebase/app';
import { collection, getFirestore, onSnapshot, orderBy, query, runTransaction, doc, setLogLevel, where } from 'firebase/firestore';

const fb = { apiKey: process.env.VITE_FIREBASE_API_KEY, projectId: process.env.VITE_FIREBASE_PROJECT_ID, appId: process.env.VITE_FIREBASE_APP_ID };
setLogLevel('silent');
const db = getFirestore(getApps()[0] ?? initializeApp(fb));
const TIMEOUT_MS = 55 * 60 * 1000;   // under Claude Code's one-hour background limit

const q = query(collection(db, 'claudeTasks'), where('status', '==', 'sent'), orderBy('at', 'asc'));
const timer = setTimeout(() => { console.log('WAIT: nothing new from the PMS. Start the watcher again (in the background).'); process.exit(0); }, TIMEOUT_MS);

const stop = onSnapshot(q, async (snap) => {
  const first = snap.docs[0];
  if (!first) return;
  // Claim it in a transaction so a second watcher never takes the same task.
  const ok = await runTransaction(db, async (tx) => {
    const cur = await tx.get(doc(db, 'claudeTasks', first.id));
    if (cur.data()?.status !== 'sent') return false;
    tx.update(cur.ref, { status: 'has', takenAt: new Date().toISOString() });
    return true;
  });
  if (!ok) return;
  stop(); clearTimeout(timer);
  const t = first.data();
  console.log(`PMS TASK ${first.id}\nfrom: ${t.author} in #${t.channel} at ${t.at}\n\n${t.text}\n\n` +
              `Start the watcher again (in the background) right away, then do this. When done: ` +
              `node --env-file-if-exists=.env scripts/claude-reply.mjs ${first.id} "<your reply>"`);
  process.exit(0);
});
```

### 3b. `scripts/claude-reply.mjs <taskId> "<text>"`: answer in the chat

```js
import { getApps, initializeApp } from 'firebase/app';
import { doc, getDoc, getFirestore, setDoc, updateDoc, setLogLevel } from 'firebase/firestore';
const [id, ...rest] = process.argv.slice(2);
const text = rest.join(' ').trim().slice(0, 4000);
if (!id || !text) { console.error('usage: claude-reply.mjs <taskId> "<text>"'); process.exit(2); }
const fb = { apiKey: process.env.VITE_FIREBASE_API_KEY, projectId: process.env.VITE_FIREBASE_PROJECT_ID, appId: process.env.VITE_FIREBASE_APP_ID };
setLogLevel('silent');
const db = getFirestore(getApps()[0] ?? initializeApp(fb));
const task = (await getDoc(doc(db, 'claudeTasks', id))).data();
if (!task) { console.error('no such task'); process.exit(1); }
const now = new Date().toISOString();
const mid = `m_claude_${id}`;
await setDoc(doc(db, 'chatMessages', mid), { id: mid, channel: task.channel, text, authorId: 'claude', author: 'Claude', role: 'assistant', at: now, kind: 'claude', meta: { taskId: id } });
await updateDoc(doc(db, 'claudeTasks', id), { status: 'done', reply: text, repliedAt: now });
console.log(`Replied in #${task.channel}.`);
process.exit(0);
```

Both exit explicitly: the Firestore web SDK keeps a connection open otherwise and Node never
returns.

### 3c. `package.json` scripts

```json
"claude:wait":  "node --env-file-if-exists=.env scripts/claude-wait.mjs",
"claude:reply": "node --env-file-if-exists=.env scripts/claude-reply.mjs"
```

## 4. What Claude Code needs: a `CLAUDE.md` in this repo

The scripts do nothing until Claude Code knows to run them. The repo has no `CLAUDE.md` yet.
Add one with a section like this (the rest of the file is the normal project guide):

```markdown
## The PMS bridge (team chat -> Claude)

The team reaches you from the PMS team chat by writing `@claude ...`. Those asks land in
Firestore and you pick them up with a watcher. Rules:

1. When asked to "watch the PMS" / "listen to the chat" / "connect to the PMS", start the
   watcher IN THE BACKGROUND and leave it: `npm run claude:wait` (Bash with
   run_in_background: true). Say in one line that you are listening.
2. When the watcher exits with `PMS TASK <id>`: start a new watcher in the background FIRST,
   then do the task exactly as if the author had typed it here. You have the repo, the
   terminal and the laptop; use them.
3. When the task is done, answer in the chat: `npm run claude:reply -- <id> "<reply>"`.
   One reply per task, short, in plain words, written for the person who asked (Sean, Kim,
   Yash or Khush). A question back to them is also a reply; they answer with another @claude.
4. When the watcher exits with `WAIT: nothing new`, start it again. When it fails (no
   Firebase config, rules refused), say so once and stop; do not loop on an error.
5. Never run two watchers at once. The claim is a transaction, but two watchers waste a
   process each.
6. Tasks you cannot or should not do (deleting data, posting to a platform, anything
   outside this repo and its data) get a reply saying so, not a silent drop.
```

Then, in a Claude Code session opened in `Documents/Nirvanastays`, the whole connection is one
line typed once: **"watch the PMS chat."**

## 5. Honest limits

- **The laptop has to be on, with Claude Code open in this repo.** The page cannot wake Claude.
  A task sent while the laptop is closed waits in `claudeTasks` as `sent` and is picked up the
  next time the watcher starts. Show that state in the chat ("waiting for Claude") so nobody
  thinks it was lost.
- **One session, one laptop.** If two laptops both run the watcher they will split the tasks
  between them, which is fine, but each reply comes from whichever one took the task.
- **Each task costs a turn.** The watcher wakes Claude for every `@claude`, so a chatty channel
  is a chatty Claude. Keep the trigger explicit (`@claude`), never "every message".
- **Background commands in Claude Code stop after about an hour**, which is why the watcher
  exits itself at 55 minutes with `WAIT` and asks to be restarted. A missed restart just means
  tasks wait as `sent`.
- **The Firestore web SDK with the public config is only as safe as the rules.** The scripts can
  do exactly what the browser can do, no more. Server-side keys (Anthropic, Cloudinary, Meta)
  stay in `.env` on the laptop and in Vercel, never in Firestore.

## 6. Build order

1. `src/data/claudeStore.js` and the `@claude` hook in `chatStore.sendMessage` (page side).
2. `scripts/claude-wait.mjs`, `scripts/claude-reply.mjs`, the two `package.json` scripts.
3. Check Firestore rules cover `claudeTasks` (section 2c).
4. `CLAUDE.md` in the repo with section 4.
5. Test: open the PMS, type `@claude say hi` in #general, run `npm run claude:wait` by hand and
   watch it print the task and exit, run `npm run claude:reply -- <id> "hi"`, see it land in
   the chat. Then do it through Claude Code with "watch the PMS chat".
6. Later, if wanted: render `kind: 'claude'` as its own card, show "Claude has it" on the
   message, and a Claude Code hook (`.claude/settings.json`, `AskUserQuestion` PreToolUse) that
   posts "Claude has a question in the terminal" into the channel, mirroring how the Reels
   engine's `editor-says.sh` hook tells its page.

## 7. Where this came from

The Reels Editing Engine's visual editor does the same dance with local files instead of
Firestore: a page served from `127.0.0.1` posts to `/chat` and `/notes`, the server appends to
`projects/<job>/review/*.json`, and `python product/visual_editor.py wait <job>` blocks until
something new appears, claims it and exits; Claude Code restarts it after every turn. Hooks in
`.claude/settings.json` fire a shell script when Claude asks a question so the page can show a
card. Every piece here maps one to one onto that design.
