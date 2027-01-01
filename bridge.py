"""bridge.py - lets a local web page send messages to Claude Code and show the replies.

  python bridge.py serve             start the local server (leave it running)
  python bridge.py wait              the watcher: exits when a message arrives (Claude runs this in the background)
  python bridge.py todo              everything unfinished, including messages already claimed
  python bridge.py done <id> "..."   finish a message and show this reply on the page
  python bridge.py say "..."         show a line on the page without finishing anything
"""
import http.server, json, os, sys, time, uuid

# The exact addresses your site runs at while you work on it. Nothing else may send messages.
ALLOWED = {"http://localhost:3000", "http://127.0.0.1:3000"}
PORT = 47900

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), ".claude-bridge")
INBOX, TAKEN, DONE = (os.path.join(ROOT, d) for d in ("inbox", "taken", "done"))
WATCH, PAGE = os.path.join(ROOT, "watching.json"), os.path.join(ROOT, "page-seen.json")
WAIT_S, PAGE_GONE_S, HANDOFF_S = 55 * 60, 30 * 60, 15 * 60
MAX_BODY = 20_000
HERE = os.path.dirname(os.path.abspath(__file__))


def save(path, doc):
    """Write to the side, then swap in, so nobody reads half a file."""
    tmp = f"{path}.{uuid.uuid4().hex}.tmp"
    with open(tmp, "w", encoding="utf-8") as f:
        json.dump(doc, f, ensure_ascii=False)
    for attempt in range(40):
        try:
            return os.replace(tmp, path)
        except PermissionError:            # Windows: someone is reading it this instant
            if attempt == 39:
                raise
            time.sleep(0.05)


def load(path):
    try:
        with open(path, encoding="utf-8") as f:
            return json.load(f)
    except (OSError, ValueError):
        return None


def items(folder):
    docs = (load(os.path.join(folder, n)) for n in sorted(os.listdir(folder)) if n.endswith(".json"))
    return [d for d in docs if d]


def new_id():
    return f"{int(time.time() * 1000)}-{uuid.uuid4().hex[:6]}"


def watcher_state():
    """live = waiting for a message, working = Claude just took one, off = nobody is listening."""
    w = load(WATCH) or {}
    age = time.time() - w.get("at", 0)
    if w.get("handoff"):
        return "working" if age < HANDOFF_S else "off"
    return "live" if age < 15 else "off"


class Handler(http.server.BaseHTTPRequestHandler):
    def log_message(self, *a):
        pass

    def reply(self, code, doc=None, raw=None, kind="application/json"):
        body = raw if raw is not None else json.dumps(doc or {}).encode()
        self.send_response(code)
        origin = self.headers.get("Origin")
        if origin in ALLOWED:
            self.send_header("Access-Control-Allow-Origin", origin)
            self.send_header("Access-Control-Allow-Headers", "Content-Type")
            self.send_header("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
        self.send_header("Vary", "Origin")
        self.send_header("Content-Type", kind)
        self.send_header("Cache-Control", "no-store")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def host_ok(self):
        return self.headers.get("Host") in (f"127.0.0.1:{PORT}", f"localhost:{PORT}")

    def trusted(self):
        """Only this computer's address, and only from your site."""
        return self.host_ok() and self.headers.get("Origin") in ALLOWED

    def do_OPTIONS(self):
        self.reply(204 if self.trusted() else 403, raw=b"")

    def do_GET(self):
        if self.path == "/widget.js" and self.host_ok():
            with open(os.path.join(HERE, "claude-widget.js"), "rb") as f:
                return self.reply(200, raw=f.read(), kind="text/javascript; charset=utf-8")
        if self.path != "/status" or not self.trusted():
            return self.reply(403, {"error": "forbidden"})
        save(PAGE, {"at": time.time()})
        thread = [dict(m, status=s) for folder, s in ((INBOX, "waiting"), (TAKEN, "working"), (DONE, "done"))
                  for m in items(folder)]
        thread.sort(key=lambda m: m["at"])
        self.reply(200, {"claude": watcher_state(), "messages": thread[-50:]})

    def do_POST(self):
        if self.path != "/message" or not self.trusted():
            return self.reply(403, {"error": "forbidden"})
        try:
            size = int(self.headers.get("Content-Length") or 0)
            if not 0 < size <= MAX_BODY:
                raise ValueError
            body = json.loads(self.rfile.read(size))
            text = str(body["text"]).strip()
            if not text:
                raise ValueError
        except (ValueError, KeyError, TypeError):
            return self.reply(400, {"error": "empty, too long, or not a message"})
        m = {"id": new_id(), "at": time.time(), "text": text, "page": str(body.get("page") or "")[:500],
             "selected": str(body.get("selected") or "")[:2000]}
        save(os.path.join(INBOX, m["id"] + ".json"), m)
        self.reply(200, {"ok": True, "id": m["id"]})


def show(ms):
    for m in ms:
        print(json.dumps({k: m.get(k) for k in ("id", "text", "page", "selected")}, ensure_ascii=False))


def claim():
    """Move waiting messages to taken. A move happens once, so a message is never handed over twice."""
    got = []
    for m in items(INBOX):
        try:
            os.replace(os.path.join(INBOX, m["id"] + ".json"), os.path.join(TAKEN, m["id"] + ".json"))
            got.append(m)
        except OSError:
            pass
    return got


def wait():
    if watcher_state() == "live":
        return print("Already watching. Nothing to start.")
    start = time.time()
    while time.time() - start < WAIT_S:
        save(WATCH, {"at": time.time()})                       # heartbeat: the page shows "connected"
        if any(n.endswith(".json") for n in os.listdir(INBOX)):
            time.sleep(1.5)                                    # a second message may be right behind it
            got = claim()
            if got:
                save(WATCH, {"at": time.time(), "handoff": True})
                print("FROM THE PAGE. Start the watcher again in the background first, then do these:")
                return show(got)
        if time.time() - max(start, (load(PAGE) or {}).get("at", 0)) > PAGE_GONE_S:
            save(WATCH, {"at": 0})
            return print("STOP: the page has been closed for 30 minutes. Do not restart the watcher.")
        time.sleep(1.5)
    save(WATCH, {"at": 0})
    print("WAIT: nothing new. Start the watcher again in the background.")


def done(mid, text):
    path = os.path.join(TAKEN, os.path.basename(mid) + ".json")
    m = load(path)
    if not m:
        sys.exit(f"No claimed message {mid}. Run: python bridge.py todo")
    save(os.path.join(DONE, m["id"] + ".json"), dict(m, reply=text))
    os.remove(path)
    print("Shown on the page.")


def main():
    for s in (sys.stdout, sys.stderr):
        s.reconfigure(encoding="utf-8", errors="replace")
    for d in (INBOX, TAKEN, DONE):
        os.makedirs(d, exist_ok=True)
    cmd, rest = (sys.argv[1] if len(sys.argv) > 1 else ""), sys.argv[2:]
    if cmd == "serve":
        print(f"Bridge running at http://127.0.0.1:{PORT} for {', '.join(sorted(ALLOWED))}", flush=True)
        http.server.ThreadingHTTPServer(("127.0.0.1", PORT), Handler).serve_forever()
    elif cmd == "wait":
        wait()
    elif cmd == "todo":
        claim()
        left = items(TAKEN)
        show(left) if left else print("Nothing is waiting.")
    elif cmd == "done" and len(rest) == 2:
        done(*rest)
    elif cmd == "say" and len(rest) == 1:
        i = new_id()
        save(os.path.join(DONE, i + ".json"), {"id": i, "at": time.time(), "text": "", "reply": rest[0]})
        print("Shown on the page.")
    else:
        sys.exit(__doc__)


if __name__ == "__main__":
    main()
