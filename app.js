/* ============================================================
   Should I Evolve? — Pokémon evolution advisor
   Data comes from a local CSV, pre-processed into pokemon-data.json.
   The recommendation is rule-based and fully transparent.
   ============================================================ */

const IMG_BASE = "https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/";

const STAT_KEYS = [
  ["hp", "HP"],
  ["attack", "Attack"],
  ["defense", "Defense"],
  ["special_attack", "Sp. Atk"],
  ["special_defense", "Sp. Def"],
  ["speed", "Speed"],
];

const TYPE_COLORS = {
  normal:"#A8A878", fire:"#F08030", water:"#6890F0", electric:"#F8D030",
  grass:"#78C850", ice:"#98D8D8", fighting:"#C03028", poison:"#A040A0",
  ground:"#E0C068", flying:"#A890F0", psychic:"#F85888", bug:"#A8B820",
  rock:"#B8A038", ghost:"#705898", dragon:"#7038F8", dark:"#705848",
  steel:"#B8B8D0", fairy:"#EE99AC",
};

let POKEMON = [];        // array
let BY_SPECIES = {};     // species_id -> record
let BY_NAME = {};        // name -> record

/* ---------- Load data ---------- */
fetch("pokemon-data.json")
  .then(r => r.json())
  .then(data => {
    POKEMON = data;
    data.forEach(p => { BY_SPECIES[p.species_id] = p; BY_NAME[p.name] = p; });
    document.getElementById("dataNote").textContent = `${data.length} Pokémon loaded`;
    initQuickPicks();
    // Deep-link support: ?p=charmander
    const q = new URLSearchParams(location.search).get("p");
    if (q && BY_NAME[q.toLowerCase()]) select(BY_NAME[q.toLowerCase()]);
  })
  .catch(() => {
    document.getElementById("emptyState").innerHTML =
      "<p>Couldn't load the Pokémon data file. If you're running this locally, use a local server rather than opening the file directly.</p>";
  });

/* ---------- Search ---------- */
const searchEl = document.getElementById("search");
const sugEl = document.getElementById("suggestions");
let activeIdx = -1;

// Build the list to show for a given query.
// Empty query -> every Pokémon, alphabetical (browse mode).
// Otherwise   -> matches only, alphabetical.
function listFor(q){
  const query = q.trim().toLowerCase();
  const pool = query
    ? POKEMON.filter(p => p.name.includes(query) || String(p.id) === query)
    : POKEMON.slice();
  return pool.sort((a, b) => a.name.localeCompare(b.name));
}

function showList(){
  renderSuggestions(listFor(searchEl.value));
}

// Open the full alphabetical list as soon as the box is clicked/focused.
searchEl.addEventListener("focus", showList);
searchEl.addEventListener("click", showList);
// Narrow (or restore) the list as the user types.
searchEl.addEventListener("input", showList);

searchEl.addEventListener("keydown", e => {
  const items = [...sugEl.querySelectorAll("li")];
  if (!items.length) return;
  if (e.key === "ArrowDown") { e.preventDefault(); activeIdx = (activeIdx + 1) % items.length; }
  else if (e.key === "ArrowUp") { e.preventDefault(); activeIdx = (activeIdx - 1 + items.length) % items.length; }
  else if (e.key === "Enter") { e.preventDefault(); if (items[activeIdx]) items[activeIdx].click(); else if (items[0]) items[0].click(); return; }
  else if (e.key === "Escape") { return closeSuggestions(); }
  items.forEach((it, i) => it.classList.toggle("active", i === activeIdx));
  if (items[activeIdx]) items[activeIdx].scrollIntoView({ block: "nearest" });
});

document.addEventListener("click", e => {
  if (!e.target.closest(".search-block")) closeSuggestions();
});

function renderSuggestions(matches) {
  activeIdx = -1;
  if (!matches.length) {
    sugEl.innerHTML = `<li class="no-match" aria-disabled="true">No Pokémon matches that</li>`;
    sugEl.classList.add("open");
    return;
  }
  sugEl.innerHTML = matches.map(p => `
    <li data-sid="${p.species_id}" role="option">
      ${p.image
        ? `<img src="${IMG_BASE}${p.image}" alt="" loading="lazy" onerror="this.style.visibility='hidden'">`
        : `<span style="width:28px;height:28px;display:inline-block"></span>`}
      <span class="cap">${p.name}</span>
      <span class="sid">#${String(p.id).padStart(3,"0")}</span>
    </li>`).join("");
  sugEl.classList.add("open");
  sugEl.querySelectorAll("li").forEach(li => {
    li.addEventListener("click", () => select(BY_SPECIES[+li.dataset.sid]));
  });
}
function closeSuggestions(){ sugEl.classList.remove("open"); sugEl.innerHTML=""; activeIdx=-1; }

/* ---------- Quick picks ---------- */
function initQuickPicks(){
  const picks = ["bulbasaur","charmander","eevee","magikarp","pikachu","dragonair"];
  const el = document.getElementById("quickPicks");
  el.innerHTML = picks
    .filter(n => BY_NAME[n])
    .map(n => `<button data-n="${n}">${n}</button>`).join("");
  el.querySelectorAll("button").forEach(b =>
    b.addEventListener("click", () => select(BY_NAME[b.dataset.n])));
}

/* ============================================================
   DECISION ENGINE
   Given a Pokémon, decide whether to evolve it.
   ============================================================ */
function evaluate(mon){
  const targets = (mon.evolves_into || []).map(sid => BY_SPECIES[sid]).filter(Boolean);

  if (targets.length === 0){
    return { verdict:"cannot", targets:[], reasons:[
      { kind:"info", html:`<strong>${cap(mon.name)}</strong> has no further evolution in this dataset — it's a final form. There's nothing to evolve into.` }
    ]};
  }

  // Evaluate each target independently, then summarise.
  const perTarget = targets.map(t => scoreEvolution(mon, t));

  // Overall verdict = best available option
  const best = perTarget.reduce((a,b) => b.score > a.score ? b : a);
  let verdict;
  if (best.bstGain > 0) verdict = "yes";
  else if (best.bstGain === 0) verdict = "consider";
  else verdict = "no";

  return { verdict, targets:perTarget, branching: targets.length > 1, mon };
}

/* Score a single mon -> target evolution */
function scoreEvolution(mon, target){
  const deltas = {};
  let bstGain = 0;
  STAT_KEYS.forEach(([k]) => {
    const d = target.stats[k] - mon.stats[k];
    deltas[k] = d; bstGain += d;
  });

  const reasons = [];
  // 1. Base stat total — the primary driver
  if (bstGain > 0){
    reasons.push({ kind:"pos",
      html:`Evolving raises the base stat total by <strong>+${bstGain}</strong> (${mon.bst} → ${target.bst}), a stronger Pokémon overall.` });
  } else if (bstGain === 0){
    reasons.push({ kind:"info",
      html:`The base stat total is unchanged (${mon.bst}). Any benefit is in the stat spread, not raw totals.` });
  } else {
    reasons.push({ kind:"neg",
      html:`The base stat total actually drops by <strong>${bstGain}</strong> (${mon.bst} → ${target.bst}) — unusual, worth a closer look before committing.` });
  }

  // 2. Biggest stat swing, so the user sees WHERE the change lands
  const sorted = STAT_KEYS.map(([k,label]) => ({k,label,d:deltas[k]}))
    .sort((a,b) => Math.abs(b.d) - Math.abs(a.d));
  const top = sorted[0];
  if (top.d !== 0){
    reasons.push({ kind: top.d>0 ? "pos":"neg",
      html:`Biggest change is <strong>${top.label}</strong> (${top.d>0?"+":""}${top.d}).` });
  }

  // 3. Type change flag
  const monTypes = [mon.type_1, mon.type_2].filter(Boolean).sort().join("/");
  const tgtTypes = [target.type_1, target.type_2].filter(Boolean).sort().join("/");
  if (monTypes !== tgtTypes){
    reasons.push({ kind:"info",
      html:`Typing changes from <strong>${prettyTypes(mon)}</strong> to <strong>${prettyTypes(target)}</strong>, which shifts its matchups.` });
  }

  // 4. Does the target evolve further? (planning ahead)
  if (target.evolves_into && target.evolves_into.length){
    reasons.push({ kind:"info",
      html:`<strong>${cap(target.name)}</strong> can evolve again later, so this isn't the final stage.` });
  }

  return { target, deltas, bstGain, score:bstGain, reasons };
}

/* ---------- Render result ---------- */
function select(mon){
  if (!mon) return;
  searchEl.value = cap(mon.name);
  closeSuggestions();
  history.replaceState(null,"",`?p=${mon.name}`);
  document.getElementById("homeBtn").classList.remove("is-hidden");
  const res = evaluate(mon);
  document.getElementById("result").innerHTML = renderResult(mon, res);
  window.scrollTo({ top: 0, behavior: "smooth" });
}

/* ---------- Reset to the fresh landing view ---------- */
function goHome(){
  searchEl.value = "";
  closeSuggestions();
  history.replaceState(null, "", location.pathname);   // strip ?p=
  document.getElementById("homeBtn").classList.add("is-hidden");
  document.getElementById("result").innerHTML = `
    <div class="empty-state" id="emptyState">
      <div class="empty-mark">?</div>
      <p>Search for a Pokémon above to see whether evolving is worth it.</p>
      <div class="quick-picks" id="quickPicks"></div>
    </div>`;
  initQuickPicks();          // repopulate the quick-pick buttons
  window.scrollTo({ top: 0, behavior: "smooth" });
}

document.getElementById("homeBtn").addEventListener("click", goHome);

function renderResult(mon, res){
  if (res.verdict === "cannot"){
    return `
      ${verdictBar("cannot", `<strong>${cap(mon.name)}</strong> can't evolve — it's already a final form.`)}
      <div class="compare"><div class="single">${monCard(mon,false)}</div></div>
      ${reasoningBlock(res.reasons, "Why")}
    `;
  }

  // Single evolution
  if (!res.branching){
    const t = res.targets[0];
    return `
      ${verdictBar(res.verdict, verdictSentence(mon, res))}
      <div class="compare">
        ${monCard(mon,false,t.deltas,"from")}
        <div class="arrow-col"><div class="arrow">→</div><div class="arrow-label">evolves to</div></div>
        ${monCard(t.target,true,t.deltas,"to")}
      </div>
      ${reasoningBlock(t.reasons, `Reasoning for evolving into ${cap(t.target.name)}`)}
    `;
  }

  // Branching evolution (e.g. Eevee)
  const targetCards = res.targets
    .slice()
    .sort((a,b)=>b.bstGain-a.bstGain)
    .map(t => `
      <div class="compare">
        ${monCard(mon,false,t.deltas,"from")}
        <div class="arrow-col"><div class="arrow">→</div><div class="arrow-label">option</div></div>
        ${monCard(t.target,true,t.deltas,"to")}
      </div>
      ${reasoningBlock(t.reasons, `If you evolve into ${cap(t.target.name)}`)}
    `).join("");

  return `
    ${verdictBar(res.verdict, verdictSentence(mon, res))}
    <p class="branch-note"><strong style="color:var(--ink);text-transform:capitalize">${cap(mon.name)}</strong> has ${res.targets.length} possible evolutions. ${
      topOptions(res).length === res.targets.length
        ? (res.targets.length === 2 ? "Both gain" : "They all gain") + " the same stat total, so the order below is not a ranking — the choice depends on which stats and typing you want."
        : "They're ranked below by stat-total gain — the choice depends on which stats and typing you want."}</p>
    <div class="branch-targets">${targetCards}</div>
  `;
}

/* All options that share the highest stat-total gain (more than one = a tie). */
function topOptions(res){
  const max = Math.max(...res.targets.map(t => t.bstGain));
  return res.targets.filter(t => t.bstGain === max);
}

/* "Vaporeon (HP +75)": the stat each option improves most, to tell tied options apart. */
function optionWithFocus(t){
  const [k, label] = STAT_KEYS.reduce((a, b) => t.deltas[b[0]] > t.deltas[a[0]] ? b : a);
  const d = t.deltas[k];
  return `<strong>${cap(t.target.name)}</strong> (${label} ${d > 0 ? "+" : ""}${d})`;
}

function listWords(items){
  return items.length <= 1 ? items.join("")
    : items.slice(0, -1).join(", ") + " and " + items[items.length - 1];
}

function verdictSentence(mon, res){
  const tops = topOptions(res);
  const best = tops[0];
  const name = cap(best.target.name);
  const tied = tops.length > 1;
  const everyOption = tops.length === res.targets.length;
  const tieText = tied
    ? `${everyOption ? (tops.length === 2 ? "Both options" : `All ${tops.length} options`) : listWords(tops.map(t => `<strong>${cap(t.target.name)}</strong>`))} tie on stat total, so there is no single strongest choice. Pick by the stat you need most: ${listWords(tops.map(optionWithFocus))}.`
    : "";
  if (res.verdict === "yes"){
    if (tied) return `<strong>Yes</strong> — evolving is a net upgrade (+${best.bstGain} stat total). ${tieText}`;
    return res.branching
      ? `<strong>Yes</strong> — evolving is a net upgrade. The strongest option by stat total is <strong>${name}</strong> (+${best.bstGain}).`
      : `<strong>Yes</strong> — evolving into <strong>${name}</strong> raises its stat total by +${best.bstGain}.`;
  }
  if (res.verdict === "consider"){
    if (tied) return `<strong>Your call</strong> — the stat total doesn't rise. ${tieText}`;
    return `<strong>Your call</strong> — the stat total doesn't rise, so evolve only if you want the new typing or stat spread of <strong>${name}</strong>.`;
  }
  return `<strong>Maybe hold off</strong> — evolving into <strong>${name}</strong> lowers the stat total. Check its moves and typing before deciding.`;
}

function verdictBar(kind, html){
  const map = {
    yes:["badge-yes","Evolve"],
    consider:["badge-consider","Your call"],
    no:["badge-no","Reconsider"],
    cannot:["badge-cannot","Final form"],
  };
  const [cls,label] = map[kind];
  return `<div class="verdict">
    <span class="verdict-badge ${cls}">${label}</span>
    <span class="verdict-text">${html}</span>
  </div>`;
}

/* ---------- Card rendering ---------- */
function monCard(mon, isTarget, deltas, side){
  const cls = isTarget ? "card target" : "card";
  return `<div class="${cls}">
    <div class="card-head">
      ${sprite(mon)}
      <div>
        <div class="card-id">#${String(mon.id).padStart(3,"0")}</div>
        <div class="card-name">${mon.name}</div>
        <div class="types">${typeChips(mon)}</div>
      </div>
    </div>
    <div class="stats">
      <div class="bst-row">
        <span class="lbl">Base stat total</span>
        <span class="val">${mon.bst}</span>
      </div>
      ${STAT_KEYS.map(([k,label]) => statRow(mon, k, label, deltas, side, isTarget)).join("")}
    </div>
  </div>`;
}

function statRow(mon, key, label, deltas, side, isTarget){
  const val = mon.stats[key];
  const pct = Math.min(100, (val/180)*100); // 180 ~ practical max for scaling bars
  let deltaHtml = "";
  if (deltas && side === "to"){
    const d = deltas[key];
    if (d !== 0) deltaHtml = ` <span class="delta ${d>0?'up':'down'}">${d>0?'+':''}${d}</span>`;
  }
  return `<div class="stat">
    <span class="name">${label}</span>
    <span class="bar-track"><span class="bar-fill" style="width:${pct}%"></span></span>
    <span class="num">${val}${deltaHtml}</span>
  </div>`;
}

function sprite(mon){
  if (mon.image){
    return `<img class="sprite" src="${IMG_BASE}${mon.image}" alt="${mon.name}" loading="lazy"
      onerror="this.outerHTML='<div class=&quot;sprite-missing&quot;>No image</div>'">`;
  }
  return `<div class="sprite-missing">No image<br>available</div>`;
}

function typeChips(mon){
  return [mon.type_1, mon.type_2].filter(Boolean).map(t =>
    `<span class="type-chip" style="background:${TYPE_COLORS[t]||'#888'}">${t}</span>`).join("");
}
function prettyTypes(mon){
  return [mon.type_1, mon.type_2].filter(Boolean).map(cap).join("/");
}

/* ---------- Reasoning block ---------- */
function reasoningBlock(reasons, heading){
  return `<div class="reasoning">
    <h3>${heading}</h3>
    <ul>${reasons.map(r => `<li class="${r.kind}"><span class="dot"></span><span>${r.html}</span></li>`).join("")}</ul>
  </div>`;
}

/* ---------- utils ---------- */
function cap(s){ return s ? s.charAt(0).toUpperCase()+s.slice(1) : s; }
