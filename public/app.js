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

// ---------- languages ----------
const TEXT = {
  en: {
    file: "cards.json", voice: "en-US", other: "ES", otherLabel: "Ver en español",
    tagline: "bite-sized astronomy",
    mix: "🚀 Mix", vs: "⚖️ What's the difference?", saved: "❤️ Saved",
    save: "🤍 Save", savedBtn: "❤️ Saved", listen: "🔊 Listen", stop: "⏹ Stop",
    share: "📤 Share", copied: "✅ Link copied", install: "📲 Install",
    shareText: (title) => `🔭 ${title} – an astronomy card from Star Tales`,
    idea: "What scientists think", picture: "Picture", book: "Book", section: "section", source: "Source",
    swipe: "⬆ Swipe up for more",
    emptyTitle: "Nothing saved yet", emptyText: "Tap “Save” on any card you love and it will show up here.",
    errorTitle: "Houston, we have a problem", errorText: "The cards could not be loaded. Check your internet connection and try again.",
    aboutTitle: "About Star Tales",
    about1: "Swipe up to discover the universe one small card at a time. Tap ❤️ to save a card, 🔊 to hear it read aloud and 📤 to share it. Your saved cards and progress stay on this device only.",
    about2: "The pictures and facts come from the free textbook <a href=\"https://openstax.org/details/books/astronomy\" target=\"_blank\" rel=\"noopener\"><em>Astronomy</em> by OpenStax</a> (LibreTexts edition), licensed <a href=\"https://creativecommons.org/licenses/by/4.0/\" target=\"_blank\" rel=\"noopener\">CC BY 4.0</a>. The text was shortened and rewritten for young readers. Cards in “Space News” come from NASA news releases instead. A few cards use free pictures from Wikimedia Commons. Each card shows its picture credit and its source.",
    reset: "Reset my progress", back: "Back to space 🚀",
    helpTitle: "Put Star Tales on your home screen", helpIntro: "On an iPhone or iPad:",
    help1: "Tap the <strong>Share</strong> button (the square with an arrow pointing up).",
    help2: "Scroll down and tap <strong>Add to Home Screen</strong>.",
    help3: "Tap <strong>Add</strong>.",
    helpEnd: "Star Tales will then open from its own icon, like any other app.", gotIt: "Got it",
  },
  es: {
    file: "cards-es.json", voice: "es-MX", other: "EN", otherLabel: "View in English",
    tagline: "astronomía en bocaditos",
    mix: "🚀 Mezcla", vs: "⚖️ ¿Cuál es la diferencia?", saved: "❤️ Guardadas",
    save: "🤍 Guardar", savedBtn: "❤️ Guardada", listen: "🔊 Escuchar", stop: "⏹ Parar",
    share: "📤 Compartir", copied: "✅ Enlace copiado", install: "📲 Instalar",
    shareText: (title) => `🔭 ${title} – una tarjeta de astronomía de Star Tales`,
    idea: "Lo que piensan los científicos", picture: "Imagen", book: "Libro", section: "sección", source: "Fuente",
    swipe: "⬆ Desliza hacia arriba para ver más",
    emptyTitle: "Aún no has guardado nada", emptyText: "Toca “Guardar” en cualquier tarjeta que te guste y aparecerá aquí.",
    errorTitle: "Houston, tenemos un problema", errorText: "No se pudieron cargar las tarjetas. Revisa tu conexión a internet e inténtalo de nuevo.",
    aboutTitle: "Acerca de Star Tales",
    about1: "Desliza hacia arriba para descubrir el universo, una tarjeta a la vez. Toca ❤️ para guardar una tarjeta, 🔊 para escucharla y 📤 para compartirla. Tus tarjetas guardadas y tu progreso se quedan solo en este dispositivo.",
    about2: "Las imágenes y los datos vienen del libro de texto gratuito <a href=\"https://openstax.org/details/books/astronomy\" target=\"_blank\" rel=\"noopener\"><em>Astronomy</em> de OpenStax</a> (edición de LibreTexts), con licencia <a href=\"https://creativecommons.org/licenses/by/4.0/\" target=\"_blank\" rel=\"noopener\">CC BY 4.0</a>. El texto fue resumido, reescrito para lectores jóvenes y traducido al español. Las tarjetas de “Noticias del espacio” vienen de comunicados de la NASA. Algunas tarjetas usan imágenes libres de Wikimedia Commons. Cada tarjeta muestra el crédito de su imagen y su fuente.",
    reset: "Reiniciar mi progreso", back: "Volver al espacio 🚀",
    helpTitle: "Pon Star Tales en tu pantalla de inicio", helpIntro: "En un iPhone o iPad:",
    help1: "Toca el botón <strong>Compartir</strong> (el cuadrado con una flecha hacia arriba).",
    help2: "Baja y toca <strong>Agregar a inicio</strong>.",
    help3: "Toca <strong>Agregar</strong>.",
    helpEnd: "Star Tales se abrirá desde su propio ícono, como cualquier otra app.", gotIt: "Entendido",
  },
};
let lang = store.get("startales.lang", null) || ((navigator.language || "en").toLowerCase().startsWith("es") ? "es" : "en");
if (!TEXT[lang]) lang = "en";
let T = TEXT[lang];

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
    if (card.idea) parts.push(T.idea + ". " + card.idea);
    if (card.wow) parts.push(card.wow);
  }
  return parts.join(". ");
}

function stopSpeaking() {
  if ("speechSynthesis" in window) speechSynthesis.cancel();
  speakingId = null;
  document.querySelectorAll(".listen.on").forEach((b) => { b.classList.remove("on"); b.textContent = T.listen; });
}

function toggleSpeak(card, button) {
  const wasThis = speakingId === card.id;
  stopSpeaking();
  if (wasThis) return;
  const u = new SpeechSynthesisUtterance(cardSpeech(card));
  u.lang = T.voice;
  u.rate = 0.95;
  u.onend = u.onerror = () => { if (speakingId === card.id) stopSpeaking(); };
  speakingId = card.id;
  button.classList.add("on");
  button.textContent = T.stop;
  speechSynthesis.speak(u);
}

// ---------- sharing ----------
async function shareCard(card, button) {
  const url = new URL(location.href);
  url.hash = "";
  url.search = "?c=" + card.id;
  const text = T.shareText(card.title);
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
  button.textContent = T.copied;
  setTimeout(() => { button.textContent = T.share; }, 2000);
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
  body.append(el("div", "tag", card.type === "vs" ? T.vs : `${topic.emoji} ${topic.name}`));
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
    if (card.idea) {
      const idea = el("p", "idea", card.idea);
      idea.dataset.label = "🔬 " + T.idea + ": ";
      body.append(idea);
    }
    if (card.wow) body.append(el("p", "wow", card.wow));
  }

  const actions = el("div", "actions");
  const like = el("button", "pill like" + (liked.has(card.id) ? " on" : ""), liked.has(card.id) ? T.savedBtn : T.save);
  like.setAttribute("aria-pressed", liked.has(card.id));
  like.onclick = () => {
    const on = !liked.has(card.id);
    on ? liked.add(card.id) : liked.delete(card.id);
    store.set("startales.liked", [...liked]);
    like.classList.toggle("on", on);
    like.textContent = on ? T.savedBtn : T.save;
    like.setAttribute("aria-pressed", on);
  };
  actions.append(like);
  if ("speechSynthesis" in window) {
    const listen = el("button", "pill listen", T.listen);
    listen.onclick = () => toggleSpeak(card, listen);
    actions.append(listen);
  }
  const share = el("button", "pill share", T.share);
  share.onclick = () => shareCard(card, share);
  actions.append(share);

  let who = card.credit ? card.credit.replace(/^credit[^:]*:\s*/, "") : "OpenStax Astronomy";
  if (lang === "es") who = who.replace(/modification of work by/g, "modificación del trabajo de").replace("Image Processing", "Procesamiento de imagen").replace("public domain", "dominio público").replace("photo:", "foto:");
  const credit = el("div", "credit", card.fig
    ? `${T.picture}: ${who} · ${T.book}: Fig. ${card.fig}, ${T.section} ${card.sec}`
    : card.picOnly ? `${T.picture}: ${who}, ${card.src}`
    : `${T.source}: ${card.src} · ${T.picture}: ${who}`); // news cards: the source comes first

  node.append(media, body, actions, credit);
  if (isFirst) node.append(el("div", "hint", T.swipe));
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
function messageCard(emoji, title, text) {
  const card = el("section", "card empty");
  card.append(el("div", "big", emoji), el("h2", "", title), el("p", "", text));
  return card;
}

function render() {
  stopSpeaking();
  watcher.disconnect();
  feed.replaceChildren();
  const cards = pickCards();
  if (!cards.length) feed.append(messageCard("🤍", T.emptyTitle, T.emptyText));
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
    { id: "all", label: T.mix },
    { id: "vs", label: T.vs },
    { id: "saved", label: T.saved },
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

// Fixed words on the page (top bar and the two pop-up windows).
function renderPageText() {
  document.documentElement.lang = lang;
  document.title = "Star Tales – " + T.tagline;
  document.querySelectorAll("[data-t]").forEach((node) => { node.innerHTML = T[node.dataset.t]; });
  const langBtn = $("#langBtn");
  langBtn.textContent = T.other;
  langBtn.setAttribute("aria-label", T.otherLabel);
  langBtn.title = T.otherLabel;
}

async function load() {
  renderPageText();
  try {
    data = await (await fetch(T.file)).json();
  } catch {
    feed.replaceChildren(messageCard("🛰️", T.errorTitle, T.errorText));
    return;
  }
  renderChips();
  updateCount();
  render();
}

// ---------- controls ----------
function step(dir) {
  feed.scrollBy({ top: dir * feed.clientHeight, behavior: "smooth" });
}
$("#up").onclick = () => step(-1);
$("#down").onclick = () => step(1);
document.addEventListener("keydown", (e) => {
  if (document.querySelector("dialog[open]")) return;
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
$("#langBtn").onclick = () => {
  const current = feed.querySelector(".card[data-id]") && [...feed.querySelectorAll(".card[data-id]")]
    .find((c) => c.getBoundingClientRect().top >= -10);
  if (current && filter === "all") startId = current.dataset.id; // stay on the same card
  lang = lang === "en" ? "es" : "en";
  T = TEXT[lang];
  store.set("startales.lang", lang);
  load();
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

load();
