/*!
 * Embeddable chat widget. Add to any page:
 *   <script src="https://YOUR-SERVER/chatbot.js" defer></script>
 * Optional attributes on the script tag:
 *   data-api="https://YOUR-SERVER"   (defaults to the script's own origin)
 *   data-accent="#2a45f0"            (button and user-bubble colour)
 */
(function () {
  "use strict";
  if (window.__siteChatLoaded) return;
  window.__siteChatLoaded = true;

  var script = document.currentScript || document.querySelector('script[src$="chatbot.js"]');
  var API = (script && script.dataset.api) || (script ? new URL(script.src).origin : "");
  var ACCENT = (script && script.dataset.accent) || "#2a45f0";
  var MODE = (script && script.dataset.local) || "";
  var LOCAL = MODE === "true";
  var HYBRID = MODE === "hybrid";
  var STORE_KEY = "site-chat-history-v1";
  var MAX_STORED = 30;

  var cfg = {
    name: "Assistant",
    greeting: "Hi, how can I help?",
    suggestions: [],
    placeholder: "Type your question",
  };
  var messages = []; // {role, content}
  var busy = false;
  var abortCtl = null;
  var lastUserText = "";

  /* ---------- styles (inside shadow root, so they never clash with your site) ---------- */
  var css = `
:host { all: initial; }
*, *::before, *::after { box-sizing: border-box; }
.wrap { --accent: ${ACCENT}; --ink: #121c36; --soft: #5a6580; --line: #dde2ee; --bg: #ffffff; --bg2: #f2f4f8;
  --bot: #eef1f7; font-family: system-ui, -apple-system, "Segoe UI", Roboto, sans-serif; font-size: 15px; line-height: 1.5; color: var(--ink); }
@media (prefers-color-scheme: dark) {
  .wrap { --ink: #e8ebf4; --soft: #9aa4bd; --line: #2b3350; --bg: #161c30; --bg2: #101525; --bot: #222a45; }
}
button { font: inherit; cursor: pointer; }
.launcher { position: fixed; right: 20px; bottom: 20px; z-index: 2147483000; width: 56px; height: 56px; border-radius: 50%;
  border: 0; background: var(--accent); color: #fff; display: grid; place-items: center;
  box-shadow: 0 6px 20px rgba(18,28,54,.28); transition: transform .15s ease; }
.launcher:hover { transform: scale(1.06); }
.launcher:focus-visible, .icon-btn:focus-visible, .chip:focus-visible, .send:focus-visible, textarea:focus-visible, .retry:focus-visible {
  outline: 3px solid var(--accent); outline-offset: 2px; }
.launcher svg { width: 26px; height: 26px; }
.panel { position: fixed; right: 20px; bottom: 90px; z-index: 2147483000; width: 380px; max-width: calc(100vw - 24px);
  height: 580px; max-height: calc(100vh - 110px); background: var(--bg); border: 1px solid var(--line); border-radius: 16px;
  box-shadow: 0 18px 48px rgba(18,28,54,.28); display: flex; flex-direction: column; overflow: hidden;
  opacity: 0; transform: translateY(10px) scale(.98); pointer-events: none; visibility: hidden;
  transition: opacity .18s ease, transform .18s ease, visibility 0s linear .18s; }
.panel.open { opacity: 1; transform: none; pointer-events: auto; visibility: visible; transition-delay: 0s; }
.head { display: flex; align-items: center; gap: 10px; padding: 14px 14px 14px 18px; border-bottom: 1px solid var(--line); background: var(--bg); }
.head .title { flex: 1; min-width: 0; }
.head .name { font-weight: 650; font-size: 15.5px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.head .status { font-size: 12.5px; color: var(--soft); display: flex; align-items: center; gap: 6px; }
.dot { width: 7px; height: 7px; border-radius: 50%; background: #2fb36d; display: inline-block; }
.icon-btn { background: transparent; border: 0; color: var(--soft); width: 34px; height: 34px; border-radius: 8px; display: grid; place-items: center; }
.icon-btn:hover { background: var(--bg2); color: var(--ink); }
.icon-btn svg { width: 18px; height: 18px; }
.log { flex: 1; overflow-y: auto; padding: 18px 16px 8px; background: var(--bg2); scroll-behavior: smooth; }
.msg { display: flex; margin-bottom: 12px; }
.msg.user { justify-content: flex-end; }
.bubble { max-width: 86%; padding: 10px 14px; border-radius: 16px; word-wrap: break-word; overflow-wrap: anywhere; }
.msg.bot .bubble { background: var(--bot); border-bottom-left-radius: 5px; }
.msg.user .bubble { background: var(--accent); color: #fff; border-bottom-right-radius: 5px; white-space: pre-wrap; }
.bubble p { margin: 0 0 8px; } .bubble p:last-child { margin-bottom: 0; }
.bubble ul, .bubble ol { margin: 0 0 8px; padding-left: 20px; } .bubble li { margin-bottom: 3px; }
.bubble a { color: var(--accent); text-underline-offset: 2px; }
.bubble code { font-family: ui-monospace, Menlo, Consolas, monospace; font-size: 13px; background: rgba(120,130,160,.2); padding: 1px 5px; border-radius: 4px; }
.bubble pre { margin: 0 0 8px; background: #121c36; color: #e6eaf8; padding: 10px 12px; border-radius: 8px; overflow-x: auto; }
.bubble pre code { background: none; padding: 0; color: inherit; }
.typing { display: inline-flex; gap: 4px; padding: 4px 2px; }
.typing i { width: 7px; height: 7px; border-radius: 50%; background: var(--soft); animation: blink 1.2s infinite ease-in-out; }
.typing i:nth-child(2) { animation-delay: .15s; } .typing i:nth-child(3) { animation-delay: .3s; }
@keyframes blink { 0%, 80%, 100% { opacity: .25; } 40% { opacity: 1; } }
.chips { display: flex; flex-wrap: wrap; gap: 8px; margin: 4px 0 12px; }
.chip { background: var(--bg); border: 1px solid var(--line); color: var(--ink); border-radius: 999px; padding: 7px 13px; font-size: 13.5px; }
.chip:hover { border-color: var(--accent); color: var(--accent); }
.err { background: #fdecec; color: #8a1f1f; border-radius: 12px; padding: 10px 14px; font-size: 14px; margin-bottom: 12px; }
@media (prefers-color-scheme: dark) { .err { background: #3a2026; color: #ffb4b4; } }
.retry { margin-left: 8px; background: none; border: 0; color: inherit; text-decoration: underline; padding: 0; }
.form { display: flex; align-items: flex-end; gap: 8px; padding: 12px; border-top: 1px solid var(--line); background: var(--bg); }
textarea { flex: 1; resize: none; border: 1px solid var(--line); border-radius: 12px; padding: 10px 12px; font: inherit; color: var(--ink);
  background: var(--bg2); max-height: 120px; min-height: 42px; line-height: 1.4; }
textarea::placeholder { color: var(--soft); }
.send { width: 42px; height: 42px; flex: none; border-radius: 12px; border: 0; background: var(--accent); color: #fff; display: grid; place-items: center; }
.send:disabled { opacity: .45; cursor: not-allowed; }
.send svg { width: 19px; height: 19px; }
.foot { text-align: center; font-size: 11.5px; color: var(--soft); padding: 0 12px 10px; background: var(--bg); }
@media (max-width: 520px) {
  .panel { right: 0; bottom: 0; left: 0; width: 100%; max-width: 100%; height: 100%; max-height: 100%; border-radius: 0; border: 0; }
  .launcher { right: 14px; bottom: 14px; }
}
@media (prefers-reduced-motion: reduce) { .panel, .launcher { transition: none; } .typing i { animation: none; opacity: .6; } }
`;

  var ICON = {
    chat: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12a8 8 0 0 1-11.6 7.1L4 20.5l1.5-4.6A8 8 0 1 1 21 12z"/></svg>',
    close: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg>',
    trash: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 7h16M10 11v6M14 11v6M6 7l1 12a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2l1-12M9 7V4h6v3"/></svg>',
    send: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12h14M13 6l6 6-6 6"/></svg>',
    stop: '<svg viewBox="0 0 24 24" fill="currentColor"><rect x="6" y="6" width="12" height="12" rx="2"/></svg>',
  };

  /* ---------- tiny, safe markdown renderer ---------- */
  function esc(s) {
    return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  }
  function inline(s) {
    s = esc(s);
    s = s.replace(/`([^`]+)`/g, "<code>$1</code>");
    s = s.replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>");
    s = s.replace(/(^|[\s(])\*([^*\s][^*]*)\*/g, "$1<em>$2</em>");
    s = s.replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+|mailto:[^\s)]+)\)/g, '<a href="$2" target="_blank" rel="noopener noreferrer">$1</a>');
    s = s.replace(/(^|[\s(])((?:https?:\/\/)[^\s<)]+)/g, '$1<a href="$2" target="_blank" rel="noopener noreferrer">$2</a>');
    s = s.replace(/(^|[\s(])([\w.+-]+@[\w-]+\.[\w.-]+)/g, '$1<a href="mailto:$2">$2</a>');
    return s;
  }
  function render(md) {
    var out = [], lines = md.replace(/\r/g, "").split("\n"), i = 0;
    while (i < lines.length) {
      var line = lines[i];
      if (/^```/.test(line)) {
        var code = []; i++;
        while (i < lines.length && !/^```/.test(lines[i])) code.push(lines[i++]);
        i++;
        out.push("<pre><code>" + esc(code.join("\n")) + "</code></pre>");
      } else if (/^\s*[-*]\s+/.test(line)) {
        var items = [];
        while (i < lines.length && /^\s*[-*]\s+/.test(lines[i])) items.push("<li>" + inline(lines[i++].replace(/^\s*[-*]\s+/, "")) + "</li>");
        out.push("<ul>" + items.join("") + "</ul>");
      } else if (/^\s*\d+[.)]\s+/.test(line)) {
        var oitems = [];
        while (i < lines.length && /^\s*\d+[.)]\s+/.test(lines[i])) oitems.push("<li>" + inline(lines[i++].replace(/^\s*\d+[.)]\s+/, "")) + "</li>");
        out.push("<ol>" + oitems.join("") + "</ol>");
      } else if (!line.trim()) {
        i++;
      } else {
        var para = [];
        while (i < lines.length && lines[i].trim() && !/^```/.test(lines[i]) && !/^\s*([-*]|\d+[.)])\s+/.test(lines[i])) para.push(inline(lines[i++]));
        out.push("<p>" + para.join("<br>") + "</p>");
      }
    }
    return out.join("");
  }

  /* ---------- DOM ---------- */
  var host = document.createElement("div");
  host.setAttribute("data-site-chat", "");
  var root = host.attachShadow({ mode: "open" });
  root.innerHTML =
    "<style>" + css + "</style>" +
    '<div class="wrap">' +
    '<button class="launcher" type="button" aria-label="Open chat" aria-expanded="false">' + ICON.chat + "</button>" +
    '<section class="panel" role="dialog" aria-label="Chat" aria-modal="false">' +
    '<header class="head"><div class="title"><div class="name"></div><div class="status"><span class="dot"></span>Online</div></div>' +
    '<button class="icon-btn clear" type="button" aria-label="Start a new chat" title="New chat">' + ICON.trash + "</button>" +
    '<button class="icon-btn close" type="button" aria-label="Close chat" title="Close">' + ICON.close + "</button></header>" +
    '<div class="log" role="log" aria-live="polite" aria-relevant="additions text"></div>' +
    '<form class="form" autocomplete="off"><textarea rows="1" aria-label="Your message" maxlength="2000"></textarea>' +
    '<button class="send" type="submit" aria-label="Send message">' + ICON.send + "</button></form>" +
    '<div class="foot"></div>' +
    "</section></div>";

  var $ = function (s) { return root.querySelector(s); };
  var launcher = $(".launcher"), panel = $(".panel"), log = $(".log"), form = $(".form"),
      input = $("textarea"), sendBtn = $(".send"), nameEl = $(".name");

  /* ---------- helpers ---------- */
  function scrollDown() { log.scrollTop = log.scrollHeight; }
  function save() {
    try { localStorage.setItem(STORE_KEY, JSON.stringify(messages.slice(-MAX_STORED))); } catch (e) {}
  }
  function load() {
    try {
      var d = JSON.parse(localStorage.getItem(STORE_KEY) || "[]");
      if (Array.isArray(d)) messages = d.filter(function (m) { return m && (m.role === "user" || m.role === "assistant") && typeof m.content === "string"; });
    } catch (e) {}
  }
  function addMsg(role, text) {
    var wrap = document.createElement("div");
    wrap.className = "msg " + (role === "user" ? "user" : "bot");
    var b = document.createElement("div");
    b.className = "bubble";
    if (role === "user") b.textContent = text; else b.innerHTML = render(text);
    wrap.appendChild(b);
    log.appendChild(wrap);
    scrollDown();
    return b;
  }
  function clearErrors() { log.querySelectorAll(".err").forEach(function (e) { e.remove(); }); }
  function showChips() {
    if (!cfg.suggestions.length) return;
    var c = document.createElement("div");
    c.className = "chips";
    cfg.suggestions.forEach(function (s) {
      var b = document.createElement("button");
      b.type = "button"; b.className = "chip"; b.textContent = s;
      b.addEventListener("click", function () { c.remove(); send(s); });
      c.appendChild(b);
    });
    log.appendChild(c);
  }
  function setBusy(v) {
    busy = v;
    sendBtn.innerHTML = v ? ICON.stop : ICON.send;
    sendBtn.setAttribute("aria-label", v ? "Stop reply" : "Send message");
    sendBtn.disabled = !v && !input.value.trim();
  }
  function autoGrow() {
    input.style.height = "auto";
    input.style.height = Math.min(input.scrollHeight, 120) + "px";
  }
  function showError(msg) {
    var e = document.createElement("div");
    e.className = "err";
    e.setAttribute("role", "alert");
    e.textContent = msg + " ";
    var r = document.createElement("button");
    r.type = "button"; r.className = "retry"; r.textContent = "Try again";
    r.addEventListener("click", function () {
      e.remove();
      // Drop the unanswered user turn and resend it.
      if (messages.length && messages[messages.length - 1].role === "user") messages.pop();
      var last = log.querySelectorAll(".msg.user"); if (last.length) last[last.length - 1].remove();
      send(lastUserText);
    });
    e.appendChild(r);
    log.appendChild(e);
    scrollDown();
  }

  /* ---------- local mode: answers from a FAQ list, no server needed ---------- */
  function localAnswer(text) {
    var c = window.SITE_CHAT_CONFIG || {};
    var t = " " + text.toLowerCase().replace(/[^a-z0-9@+ ]/g, " ") + " ";
    var best = null, bestScore = 0;
    (c.faq || []).forEach(function (item) {
      var score = 0;
      item.keywords.forEach(function (k) { if (t.indexOf(" " + k.toLowerCase() + " ") > -1 || t.indexOf(k.toLowerCase()) > -1) score += k.length > 3 ? 2 : 1; });
      if (score > bestScore) { bestScore = score; best = item; }
    });
    return best ? best.answer : (c.fallback || "I don't have an answer for that. You can email Tanmay directly.");
  }
  function fakeStream(full, onChunk, signal) {
    return new Promise(function (resolve, reject) {
      var i = 0;
      var timer = setInterval(function () {
        if (signal.aborted) { clearInterval(timer); return reject(Object.assign(new Error("abort"), { name: "AbortError" })); }
        i = Math.min(full.length, i + 3);
        onChunk(full.slice(0, i));
        if (i >= full.length) { clearInterval(timer); resolve(); }
      }, 18);
    });
  }

  /* ---------- sending ---------- */
  async function send(text) {
    text = (text || "").trim();
    if (!text || busy) return;
    clearErrors();
    var chips = log.querySelector(".chips"); if (chips) chips.remove();
    lastUserText = text;
    messages.push({ role: "user", content: text });
    save();
    addMsg("user", text);
    input.value = ""; autoGrow();

    var bubble = addMsg("bot", "");
    bubble.innerHTML = '<span class="typing" aria-label="Typing"><i></i><i></i><i></i></span>';
    setBusy(true);
    abortCtl = new AbortController();
    var reply = "";

    try {
      if (LOCAL) {
        await new Promise(function (r) { setTimeout(r, 500); });
        await fakeStream(localAnswer(text), function (part) { reply = part; bubble.innerHTML = render(reply); scrollDown(); }, abortCtl.signal);
        messages.push({ role: "assistant", content: reply });
        save();
        return;
      }
      var res = await fetch(API + "/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ messages: messages }),
        signal: abortCtl.signal,
      });
      if (!res.ok) {
        var j = {}; try { j = await res.json(); } catch (e) {}
        throw new Error(j.error || "Request failed");
      }
      var reader = res.body.getReader(), dec = new TextDecoder(), buf = "";
      for (;;) {
        var r = await reader.read();
        if (r.done) break;
        buf += dec.decode(r.value, { stream: true });
        var parts = buf.split("\n\n"); buf = parts.pop();
        for (var k = 0; k < parts.length; k++) {
          var line = parts[k].replace(/^data: /, "");
          if (!line) continue;
          var ev = JSON.parse(line);
          if (ev.error) throw new Error(ev.error);
          if (ev.text) { reply += ev.text; bubble.innerHTML = render(reply); scrollDown(); }
        }
      }
      if (!reply) throw new Error("Empty reply");
      messages.push({ role: "assistant", content: reply });
      save();
    } catch (err) {
      if (err.name === "AbortError") {
        if (reply) { messages.push({ role: "assistant", content: reply }); save(); }
        else { bubble.closest(".msg").remove(); messages.pop(); save(); }
      } else if (HYBRID && !reply) {
        // The AI service is unavailable, so answer from the built-in FAQ instead.
        try {
          await fakeStream(localAnswer(text), function (part) { reply = part; bubble.innerHTML = render(reply); scrollDown(); }, new AbortController().signal);
          messages.push({ role: "assistant", content: reply });
          save();
        } catch (e2) { bubble.closest(".msg").remove(); showError("Couldn't get a reply."); }
      } else {
        bubble.closest(".msg").remove();
        showError(err.message && err.message !== "Request failed" ? err.message : "Couldn't get a reply.");
      }
    } finally {
      abortCtl = null;
      setBusy(false);
    }
  }

  /* ---------- open / close ---------- */
  function open() {
    panel.classList.add("open");
    launcher.setAttribute("aria-expanded", "true");
    launcher.setAttribute("aria-label", "Close chat");
    launcher.innerHTML = ICON.close;
    setTimeout(function () { input.focus(); scrollDown(); }, 60);
  }
  function close() {
    panel.classList.remove("open");
    launcher.setAttribute("aria-expanded", "false");
    launcher.setAttribute("aria-label", "Open chat");
    launcher.innerHTML = ICON.chat;
    launcher.focus();
  }
  function reset() {
    if (abortCtl) abortCtl.abort();
    messages = []; save();
    log.innerHTML = "";
    addMsg("assistant", cfg.greeting);
    showChips();
  }

  launcher.addEventListener("click", function () { panel.classList.contains("open") ? close() : open(); });
  $(".close").addEventListener("click", close);
  $(".clear").addEventListener("click", reset);
  root.addEventListener("keydown", function (e) { if (e.key === "Escape" && panel.classList.contains("open")) close(); });
  form.addEventListener("submit", function (e) {
    e.preventDefault();
    if (busy) { if (abortCtl) abortCtl.abort(); return; }
    send(input.value);
  });
  input.addEventListener("input", function () { autoGrow(); if (!busy) sendBtn.disabled = !input.value.trim(); });
  input.addEventListener("keydown", function (e) {
    if (e.key === "Enter" && !e.shiftKey && !e.isComposing) { e.preventDefault(); if (!busy) send(input.value); }
  });

  /* ---------- start ---------- */
  async function init() {
    try {
      if (LOCAL || HYBRID) {
        cfg = Object.assign(cfg, window.SITE_CHAT_CONFIG || {});
      } else {
        var r = await fetch(API + "/api/config");
        if (r.ok) cfg = Object.assign(cfg, await r.json());
      }
    } catch (e) { /* fall back to defaults */ }
    nameEl.textContent = cfg.name;
    panel.setAttribute("aria-label", "Chat with " + cfg.name);
    input.placeholder = cfg.placeholder;
    sendBtn.disabled = true;
    load();
    if (messages.length) {
      messages.forEach(function (m) { addMsg(m.role, m.content); });
    } else {
      addMsg("assistant", cfg.greeting);
      showChips();
    }
    document.body.appendChild(host);
  }
  if (document.body) init(); else document.addEventListener("DOMContentLoaded", init);
})();
