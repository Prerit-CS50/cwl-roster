// Shared settings for the roster page and the admin page.
// Clan colours live in style.css (--c-avengers etc.), with a dark and a light version.

const CLANS = [
  { id: "avengers",  name: "Avengers" },       // purple
  { id: "mini",      name: "Mini Avengers" },  // blue
  { id: "avengers2", name: "Avengers 2" },     // yellow
  { id: "camp",      name: "Camp Avengers" },  // red
].map((c) => ({ ...c, color: `var(--c-${c.id})` }));

// Player leagues by tier number: 1 = Skeleton 1 … 33 = Electro 33, 34-36 = Legend III-I. Icons: /assets/tiers/<n>.webp
const LEAGUES = [...["Skeleton", "Barbarian", "Archer", "Wizard", "Valkyrie", "Witch", "Golem", "P.E.K.K.A", "Titan", "Dragon", "Electro"]
  .flatMap((n, g) => [1, 2, 3].map((k) => `${n} ${g * 3 + k}`)), "Legend III", "Legend II", "Legend I"].map((name, i) => ({ id: i + 1, name }));

// Town Hall icons live in /assets/th/th<n>.png
const TH_FALLBACK = 19; // shown when a Town Hall has no icon yet

const ROSTER_SIZE = 17;

const leagueOf = (id) => LEAGUES[Number(id) - 1] || null;

function sortPlayers(list) {
  return [...list].sort((a, b) =>
    (b.th - a.th) || ((b.league || 0) - (a.league || 0)) || a.name.localeCompare(b.name));
}

// The armies an admin can give a player. Keep the ids: they're what is saved.
const ARMIES = [["fireball_minions", "Fireball Minions"], ["bowlers", "Bowlers"], ["throwers", "Throwers"], ["lavaloon", "Lavaloon"], ["hydra", "Hydra"],
  ["pekka_titans", "P.E.K.K.A Titans"], ["root_riders", "Root Riders"], ["yeti_smash", "Yeti Smash"], ["others", "Others"]];
const armyName = (id) => ARMIES.find((a) => a[0] === id)?.[1] || "";

// Defense rating, from Town Hall and how maxed the base is (percent):
//   TH19: 70% or more = 5 stars, 50% = 4.5, 30% = 4 …
//   TH18: 100% = 4.5. TH17: 100% = 4. Half a star less for each lower Town Hall, and for every 20% below that.
const TOP_TH = 19;
function defenseRating(th, pct) {
  const down = Math.max(0, TOP_TH - th), full = down ? 100 : 70;
  const steps = down + Math.ceil(Math.max(0, full - pct) / 20); // half stars lost
  return pct ? Math.max(0.5, 5 - steps / 2) : 0;
}

// Sceneries: everyone has Classic until an admin picks another
const CLASSIC = "60000000";
const sceneUrl = (id, small) => `/assets/scenes/${small ? "t/" : ""}${id || CLASSIC}.webp`;

// 0 to 5 stars in halves
function starsHtml(n) {
  return `<span class="rate" role="img" aria-label="${n} out of 5">${[1, 2, 3, 4, 5].map((i) => `<span><img src="/assets/ui/star_empty.webp" alt=""><i style="width:${Math.max(0, Math.min(1, n - i + 1)) * 100}%"><img src="/assets/ui/star.webp" alt=""></i></span>`).join("")}</span>`;
}

// Some game names are made only of invisible characters: show the player tag instead
const shownName = (p) => (String(p.name || "").replace(/[\s\u115F\u1160\u3164\uFFA0\p{C}\p{M}]/gu, "") ? p.name : p.tag || "?");

// War General: stored as a name; matches the rostered player with the same name
const sameName = (a, b) => String(a || "").trim().toLowerCase() === String(b || "").trim().toLowerCase();
const isGeneral = (clan, p) => !!clan?.general && sameName(clan.general, p.name);
const CROWN = '<svg class="crown" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M3 7l4.5 4L12 4l4.5 7L21 7l-2 12H5L3 7Z"/></svg>';

// One set of line icons
const ICONS = {
  x: '<path d="M18 6 6 18M6 6l12 12"/>',
  swords: '<path d="M14.5 17.5 3 6V3h3l11.5 11.5M13 19l6-6M16 16l4 4M19 21l2-2M14.5 6.5 18 3h3v3l-3.5 3.5M5 14l4 4M7 17l-3 3M3 19l2 2"/>',
  shield: '<path d="M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67 0C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z"/>',
  target: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1"/>',
  star: '<path d="m12 3 2.7 5.6 6.1.8-4.5 4.2 1.1 6.1L12 16.8l-5.4 2.9 1.1-6.1L3.2 9.4l6.1-.8z"/>',
  xp: '<path d="m17 11-5-5-5 5M17 18l-5-5-5 5"/>',
  trophy: '<path d="M6 9H4.5a2.5 2.5 0 0 1 0-5H6M18 9h1.5a2.5 2.5 0 0 0 0-5H18M4 22h16M10 14.66V17c0 .55-.47.98-.97 1.21C7.85 18.75 7 20.24 7 22M14 14.66V17c0 .55.47.98.97 1.21C16.15 18.75 17 20.24 17 22M18 2H6v7a6 6 0 0 0 12 0z"/>',
  army: '<path d="M3.5 21 14 3M20.5 21 10 3M15.5 21 12 15l-3.5 6M2 21h20"/>',
  plus: '<path d="M5 12h14M12 5v14"/>',
  right: '<path d="m9 18 6-6-6-6"/>',
  open: '<path d="M15 3h6v6M10 14 21 3M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/>',
  users: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2M22 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75"/><circle cx="9" cy="7" r="4"/>',
  pin: '<path d="M12 17v5M9 10.76a2 2 0 0 1-1.11 1.79l-1.78.9A2 2 0 0 0 5 15.24V16a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-.76a2 2 0 0 0-1.11-1.79l-1.78-.9A2 2 0 0 1 15 10.76V7a1 1 0 0 1 1-1 2 2 0 0 0 0-4H8a2 2 0 0 0 0 4 1 1 0 0 1 1 1z"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41"/>',
  moon: '<path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z"/>',
  inbox: '<path d="M22 12h-6l-2 3h-4l-2-3H2"/><path d="M5.45 5.11 2 12v6a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-6l-3.45-6.89A2 2 0 0 0 16.76 4H7.24a2 2 0 0 0-1.79 1.11Z"/>',
};
const icon = (n) => `<svg class="i" viewBox="0 0 24 24" aria-hidden="true">${ICONS[n]}</svg>`;
function generalLine(clan) {
  return clan?.general ? `<span class="general">${CROWN}War General <b>${esc(clan.general)}</b></span>` : "";
}
const generalTag = `<span title="War General">${CROWN}</span>`;

function esc(s) {
  return String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}

// Status dot: green = already in this clan in the game, red = not joined yet
function statusDot(p) {
  const t = p.joined ? "In the clan" : "Not in the clan yet";
  return `<span class="dot ${p.joined ? "in" : "out"}" title="${t}" aria-label="${t}"></span>`;
}

function thIcon(th, cls = "ic") {
  return `<img class="${cls}" src="/assets/th/th${th}.png" alt="TH${th}" title="Town Hall ${th}" width="96" height="96"
    onerror="this.onerror=null;this.src='/assets/th/th${TH_FALLBACK}.png'">`;
}

// Clan badge + name for the clan cards. Badges live in /assets/clans/<clan id>.png
function clanHead(c) {
  return `<span class="head"><img class="crest" src="/assets/clans/${c.id}.png" alt="" width="160" height="160"><span class="nm display">${esc(c.name).replace(/ (\S{1,2})$/, "&nbsp;$1")}</span></span>`;
}

// CWL league badge + name, e.g. "Master III" → /assets/cwl/master.png
function cwlBadge(name) {
  if (!name) return "";
  const file = name.split(" ")[0].toLowerCase();
  return `<span class="cwl"><img src="/assets/cwl/${file}.png" alt="" width="128" height="128" onerror="this.remove()">${esc(name)}</span>`;
}

function leagueIcon(id, cls = "ic") {
  const l = leagueOf(id);
  if (!l) return `<span class="${cls} lg-none" title="No league"></span>`;
  return `<img class="${cls} lg" src="/assets/tiers/${l.id}.webp" alt="${esc(l.name)}" title="${esc(l.name)}" width="96" height="96">`;
}

// Opens the clan's page inside the game
const clanLink = (tag) => `https://link.clashofclans.com/en?action=OpenClanProfile&tag=${encodeURIComponent(String(tag || "").replace(/^#/, ""))}`;

// Lets the site install to the home screen
if ("serviceWorker" in navigator) addEventListener("load", () => navigator.serviceWorker.register("/sw.js").catch(() => {}));

// ---------- light / dark theme ----------
// The first visit follows the device setting; after that the visitor's choice is remembered.
const currentTheme = () => document.documentElement.dataset.theme || "dark";
function setTheme(t) {
  document.documentElement.dataset.theme = t;
  try { localStorage.setItem("cwl-theme", t); } catch {}
  document.querySelector('meta[name="theme-color"]')?.setAttribute("content", t === "light" ? "#f5f5f7" : "#000000");
  document.querySelectorAll(".theme-btn").forEach(paintThemeBtn);
}
function paintThemeBtn(b) {
  const light = currentTheme() === "light";
  b.innerHTML = icon(light ? "moon" : "sun");
  b.setAttribute("aria-label", light ? "Switch to dark mode" : "Switch to light mode");
  b.title = b.getAttribute("aria-label");
}
document.addEventListener("click", (e) => {
  if (e.target.closest(".theme-btn")) setTheme(currentTheme() === "light" ? "dark" : "light");
});
document.addEventListener("DOMContentLoaded", () => document.querySelectorAll(".theme-btn").forEach(paintThemeBtn));
