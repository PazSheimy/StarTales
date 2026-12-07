"use strict";

const $ = (sel) => document.querySelector(sel);
const feed = $("#feed");

// Everything the app remembers lives in this browser only (localStorage).
const store = {
  get(key, fallback) {
    try { return JSON.parse(localStorage.getItem(key)) ?? fallback; } catch { return fallback; }
  },
  set(key, value) {
    try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* private mode */ }
  },
};
const liked = new Set(store.get("startales.liked", []));
const seen = new Set(store.get("startales.seen", []));

let data = { topics: [], cards: [] };
let filter = "all";
let speakingId = null;
let startId = new URLSearchParams(location.search).get("c"); // card opened from a shared link

function el(tag, cls, text) {
  const node = document.createElement(tag);
  if (cls) node.className = cls;
  if (text != null) node.textContent = text;
  return node;
}

function shuffle(list) {
  const a = list.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

// ---------- which cards to show ----------
function pickCards() {
  const all = data.cards;
  if (filter === "saved") return all.filter((c) => liked.has(c.id));
  if (filter === "vs") return all.filter((c) => c.type === "vs");
  if (filter !== "all") return all.filter((c) => c.topic === filter); // book order
  // Mix: cards you have not seen yet come first (a shared card goes to the very top).
  const first = all.find((c) => c.id === startId);
  startId = null;
  if (first) return [first, ...shuffle(all.filter((c) => c !== first))];
  return [...shuffle(all.filter((c) => !seen.has(c.id))), ...shuffle(all.filter((c) => seen.has(c.id)))];
}

// ---------- read aloud ----------
function cardSpeech(card) {
  const parts = [card.title];
  if (card.type === "vs") {
    card.sides.forEach((s) => parts.push(s.name.replace(/^\S+\s/, "") + ". " + s.text));
    if (card.sum) parts.push(card.sum);
  } else {
    parts.push(card.text);
    if (card.idea) parts.push("What scientists think. " + card.idea);
    if (card.wow) parts.push(card.wow);
  }
  return parts.join(". ");
}

function stopSpeaking() {
  if ("speechSynthesis" in window) speechSynthesis.cancel();
  speakingId = null;
  document.querySelectorAll(".listen.on").forEach((b) => { b.classList.remove("on"); b.textContent = "🔊 Listen"; });
}

function toggleSpeak(card, button) {
  const wasThis = speakingId === card.id;
  stopSpeaking();
  if (wasThis) return;
  const u = new SpeechSynthesisUtterance(cardSpeech(card));
  u.lang = "en-US";
  u.rate = 0.95;
  u.onend = u.onerror = () => { if (speakingId === card.id) stopSpeaking(); };
  speakingId = card.id;
  button.classList.add("on");
  button.textContent = "⏹ Stop";
  speechSynthesis.speak(u);
}

// ---------- sharing ----------
async function shareCard(card, button) {
  const url = new URL(location.href);
  url.hash = "";
  url.search = "?c=" + card.id;
  const text = "🔭 " + card.title + " – an astronomy card from Star Tales";
  if (navigator.share) {
    try { await navigator.share({ title: "Star Tales", text, url: url.href }); } catch { /* closed the share sheet */ }
    return;
  }
  // Computers without a share sheet: copy the link instead.
  const message = text + " " + url.href;
  try {
    await navigator.clipboard.writeText(message);
  } catch {
    const box = el("textarea");
    box.value = message;
    document.body.append(box);
    box.select();
    document.execCommand("copy");
    box.remove();
  }
  button.textContent = "✅ Link copied";
  setTimeout(() => { button.textContent = "📤 Share"; }, 2000);
}

// ---------- building a card ----------
function buildCard(card, isFirst) {
  const topic = data.topics[card.topic];
  const node = el("section", "card" + (card.type === "vs" || card.idea ? " vs" : ""));
  node.dataset.id = card.id;

  const media = el("div", "media");
  const img = el("img");
  img.src = "img/" + card.img;
  img.alt = card.imgTitle || card.title;
  img.width = card.w;
  img.height = card.h;
  img.loading = isFirst ? "eager" : "lazy";
  img.decoding = "async";
  media.append(img);

  const body = el("div", "body");
  body.append(el("div", "tag", card.type === "vs" ? "⚖️ What's the difference?" : `${topic.emoji} ${topic.name}`));
  body.append(el("h2", "", card.title));
  if (card.type === "vs") {
    card.sides.forEach((s) => {
      const side = el("div", "side");
      side.append(el("h3", "", s.name), el("p", "", s.text));
      body.append(side);
    });
    if (card.sum) body.append(el("p", "sum", card.sum));
  } else {
    body.append(el("p", "", card.text));
    if (card.idea) body.append(el("p", "idea", card.idea));
    if (card.wow) body.append(el("p", "wow", card.wow));
  }

  const actions = el("div", "actions");
  const like = el("button", "pill like" + (liked.has(card.id) ? " on" : ""), liked.has(card.id) ? "❤️ Saved" : "🤍 Save");
  like.setAttribute("aria-pressed", liked.has(card.id));
  like.onclick = () => {
    const on = !liked.has(card.id);
    on ? liked.add(card.id) : liked.delete(card.id);
    store.set("startales.liked", [...liked]);
    like.classList.toggle("on", on);
    like.textContent = on ? "❤️ Saved" : "🤍 Save";
    like.setAttribute("aria-pressed", on);
  };
  actions.append(like);
  if ("speechSynthesis" in window) {
    const listen = el("button", "pill listen", "🔊 Listen");
    listen.onclick = () => toggleSpeak(card, listen);
    actions.append(listen);
  }
  const share = el("button", "pill share", "📤 Share");
  share.onclick = () => shareCard(card, share);
  actions.append(share);
  const credit = (el("div", "credit", "Picture: " + (card.credit ? card.credit.replace(/^credit[^:]*:\s*/, "") : "OpenStax Astronomy") + " · Book: Fig. " + card.fig + ", section " + card.sec));

  node.append(media, body, actions, credit);
  if (isFirst) node.append(el("div", "hint", "⬆ Swipe up for more"));
  return node;
}

// ---------- seen tracking ----------
const watcher = new IntersectionObserver((entries) => {
  for (const entry of entries) {
    if (!entry.isIntersecting) continue;
    const id = entry.target.dataset.id;
    if (speakingId && speakingId !== id) stopSpeaking();
    if (id && !seen.has(id)) {
      seen.add(id);
      store.set("startales.seen", [...seen]);
      updateCount();
    }
  }
}, { root: feed, threshold: 0.6 });

function updateCount() {
  const total = data.cards.length;
  const n = data.cards.filter((c) => seen.has(c.id)).length;
  $("#count").textContent = (n >= total ? "🏆 " : "⭐ ") + n + " / " + total;
}

// ---------- rendering ----------
function render() {
  stopSpeaking();
  watcher.disconnect();
  feed.replaceChildren();
  const cards = pickCards();
  if (!cards.length) {
    const empty = el("section", "card empty");
    empty.append(el("div", "big", "🤍"), el("h2", "", "Nothing saved yet"), el("p", "", "Tap “Save” on any card you love and it will show up here."));
    feed.append(empty);
  }
  cards.forEach((card, i) => {
    const node = buildCard(card, i === 0);
    feed.append(node);
    watcher.observe(node);
  });
  feed.scrollTop = 0;
}

function renderChips() {
  const chips = $("#chips");
  const items = [
    { id: "all", label: "🚀 Mix" },
    { id: "vs", label: "⚖️ What's the difference?" },
    { id: "saved", label: "❤️ Saved" },
    ...data.topics.map((t) => ({ id: t.id, label: `${t.emoji} ${t.name}` })),
  ];
  chips.replaceChildren(...items.map((item) => {
    const b = el("button", "chip", item.label);
    b.setAttribute("aria-pressed", item.id === filter);
    b.onclick = () => {
      filter = item.id;
      chips.querySelectorAll(".chip").forEach((c) => c.setAttribute("aria-pressed", c === b));
      render();
    };
    return b;
  }));
}

// ---------- controls ----------
function step(dir) {
  feed.scrollBy({ top: dir * feed.clientHeight, behavior: "smooth" });
}
$("#up").onclick = () => step(-1);
$("#down").onclick = () => step(1);
document.addEventListener("keydown", (e) => {
  if ($("#about").open) return;
  if (["ArrowDown", "PageDown", " "].includes(e.key)) { e.preventDefault(); step(1); }
  if (["ArrowUp", "PageUp"].includes(e.key)) { e.preventDefault(); step(-1); }
});
$("#aboutBtn").onclick = () => $("#about").showModal();
$("#resetBtn").onclick = () => {
  seen.clear();
  store.set("startales.seen", []);
  updateCount();
  render();
  $("#about").close();
};
window.addEventListener("pagehide", stopSpeaking);

// ---------- install on the home screen ----------
const installBtn = $("#installBtn");
const installed = matchMedia("(display-mode: standalone)").matches || navigator.standalone === true;
const isApple = /iphone|ipad|ipod/i.test(navigator.userAgent) ||
  (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
let installEvent = null;
if (!installed && isApple) installBtn.hidden = false; // iPhone: the button shows the steps
window.addEventListener("beforeinstallprompt", (e) => { // Android / Chrome: one-tap install
  e.preventDefault();
  installEvent = e;
  if (!installed) installBtn.hidden = false;
});
window.addEventListener("appinstalled", () => { installBtn.hidden = true; });
installBtn.onclick = async () => {
  if (!installEvent) { $("#installHelp").showModal(); return; }
  installEvent.prompt();
  const choice = await installEvent.userChoice;
  installEvent = null;
  if (choice.outcome === "accepted") installBtn.hidden = true;
};
if ("serviceWorker" in navigator) navigator.serviceWorker.register("sw.js").catch(() => {});

fetch("cards.json")
  .then((r) => r.json())
  .then((json) => {
    data = json;
    renderChips();
    updateCount();
    render();
  })
  .catch(() => {
    const empty = el("section", "card empty");
    empty.append(el("div", "big", "🛰️"), el("h2", "", "Houston, we have a problem"), el("p", "", "The cards could not be loaded. Open the app through a web server (see the README)."));
    feed.append(empty);
  });
