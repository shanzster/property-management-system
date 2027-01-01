// The chat box on the page. It sends messages to bridge.py and shows the replies.
(() => {
  const BRIDGE = "http://127.0.0.1:47900";
  const LABEL = { live: "Claude is listening", working: "Claude is working", off: "Claude isn't listening yet" };
  const host = document.createElement("div");
  const root = host.attachShadow({ mode: "open" });          // keeps your site's styles and these apart
  root.innerHTML = `<style>
    .box{position:fixed;right:16px;bottom:16px;width:320px;max-width:calc(100vw - 32px);z-index:99999;
      font:14px/1.45 system-ui,sans-serif;background:#fff;color:#1b1b1b;border:1px solid #d5d5d5;border-radius:12px}
    summary{padding:10px 14px;cursor:pointer;font-weight:600}
    .log{max-height:280px;overflow:auto;padding:0 14px}
    .log p{margin:0 0 8px;white-space:pre-wrap;overflow-wrap:anywhere}
    .me{font-weight:600}.note{color:#666}
    form{display:flex;gap:8px;padding:10px 14px 14px}
    input{flex:1;min-width:0;font:inherit;padding:8px;border:1px solid #bbb;border-radius:8px;background:#fff;color:inherit}
    button{font:inherit;padding:8px 12px;border:0;border-radius:8px;background:#1b1b1b;color:#fff;cursor:pointer}
  </style>
  <details class="box" open><summary>Connecting</summary><div class="log" aria-live="polite"></div>
  <form><input aria-label="Message to Claude" placeholder="Ask Claude to change something"><button>Send</button></form></details>`;
  document.body.append(host);
  const $ = s => root.querySelector(s);
  const log = $(".log"), input = $("input");
  let last = "", selected = "";

  document.addEventListener("selectionchange", () => {       // remember what you highlighted before clicking the box
    const s = String(getSelection()).trim();
    if (s) selected = s;
  });

  function line(text, cls) {
    const p = document.createElement("p");
    p.textContent = text;                                    // always text, never HTML
    p.className = cls;
    log.append(p);
  }

  async function refresh() {
    try {
      const r = await fetch(BRIDGE + "/status", { cache: "no-store" });
      if (!r.ok) throw new Error(r.status);
      const s = await r.json();
      $("summary").textContent = LABEL[s.claude];
      const now = JSON.stringify(s.messages);
      if (now === last) return;
      last = now;
      log.replaceChildren();
      for (const m of s.messages) {
        if (m.text) line(m.text, "me");
        if (m.reply) line(m.reply, "reply");
        else line(m.status === "working" ? "Claude is on it" : "Sent, waiting for Claude", "note");
      }
      log.scrollTop = log.scrollHeight;
    } catch {
      $("summary").textContent = "Bridge not running";
    }
  }

  $("form").addEventListener("submit", async e => {
    e.preventDefault();
    const text = input.value.trim();
    if (!text) return;
    try {
      const r = await fetch(BRIDGE + "/message", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text, page: location.href, selected }),
      });
      if (!r.ok) throw new Error(r.status);
      input.value = ""; selected = "";                       // cleared only once it really arrived
      refresh();
    } catch {
      $("summary").textContent = "That didn't send. Is the bridge running?";
    }
  });

  (async function loop() { await refresh(); setTimeout(loop, 2000); })();
})();
