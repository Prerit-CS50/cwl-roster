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

// The armies an admin can give a player: id, name, icons. Keep the ids: they're what is saved.
const ARMIES = [
  ["fireball_minions", "Fireball Minions", ["super_minion", "rocket_balloon"]],
  ["bowlers", "Bowlers", ["super_bowler", "healer"]],
  ["throwers", "Throwers", ["thrower", "healer"]],
  ["lavaloon", "Lavaloon", ["ice_hound", "balloon_squad"]],
  ["hydra", "Hydra", ["dragons_squad", "inferno_dragon"]],
  ["pekka_titans", "P.E.K.K.A Titans", ["pekka_titan_squad", "healer"]],
  ["root_riders", "Root Riders", ["root_rider", "valkyrie"]],
  ["yeti_smash", "Yeti Smash", ["super_yeti", "ice_golem"]],
  ["others", "Others", ["barbarian"]],
];
const armyPics = (id) => (ARMIES.find((a) => a[0] === id)?.[2] || []).map((t) => `<img src="/assets/army/${t}.webp" alt="" width="96" height="96">`).join("");
const armyName = (id) => ARMIES.find((a) => a[0] === id)?.[1] || "";

// Defense rating: a rough guide to base strength, from ranked. Rivals in a ranked lobby are in the same league,
// so the league sets the stars, and how the base held there moves it half a star at most.
//   Legend I and II = 5, Legend III = 4.5, Electro = 4, Dragon = 3.5, then half a star less for each league below.
//   Worldwide, a base stops a 3-star about half the time. 70% or more is strong (+0.5), under 40% is weak (-0.5).
//   Town Hall buff: TH19 +1, TH18 +0.5. Never more than 5 stars.
function defenseRating(league, ranked, th) {
  if (!league) return 0;
  const base = league >= 35 ? 5 : league === 34 ? 4.5 : 4 - (10 - Math.floor((league - 1) / 3)) / 2;
  const held = ranked?.n >= 8 ? ranked.held / ranked.n : 0.5; // too few battles: league only
  const buff = th >= 19 ? 1 : th === 18 ? 0.5 : 0;
  return Math.min(5, Math.max(1, base + (held >= 0.7 ? 0.5 : held < 0.4 ? -0.5 : 0) + buff));
}

// Sceneries: everyone has Classic until an admin picks another
const CLASSIC = "60000000";
const sceneUrl = (id, small) => `/assets/scenes/${small ? "t/" : ""}${id || CLASSIC}.webp`;

// 0 to 5 stars in halves
function starsHtml(n) {
  return `<span class="rate" role="img" aria-label="${n} out of 5">${[1, 2, 3, 4, 5].map((i) => `<span><img src="/assets/ui/star_empty.webp" alt=""><i style="width:${Math.max(0, Math.min(1, n - i + 1)) * 100}%"><img src="/assets/ui/star.webp" alt=""></i></span>`).join("")}</span>`;
}

// Names show exactly as they are in the game, even invisible ones
const shownName = (p) => p.name;

// War General: stored as a name; matches the rostered player with the same name
const sameName = (a, b) => String(a || "").trim().toLowerCase() === String(b || "").trim().toLowerCase();
const isGeneral = (clan, p) => !!clan?.general && sameName(clan.general, p.name);
const CROWN = '<svg class="crown" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M3 7l4.5 4L12 4l4.5 7L21 7l-2 12H5L3 7Z"/></svg>';

// One set of line icons
const ICONS = {
  x: '<path d="M18 6 6 18M6 6l12 12"/>',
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
  return clan?.general ? `<span class="general">${CROWN}<b title="War General">${esc(clan.general)}</b></span>` : "";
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
