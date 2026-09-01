# Should I Evolve This Pokémon?

A small static website that helps a user decide whether to evolve a given Pokémon.
Built for an *AI in Business & Accounting* course. It runs entirely in the browser —
no backend, no API keys — so it deploys straight to GitHub Pages.

## What it does

Search any Pokémon (Gens 1–6). The tool then:

- Shows the Pokémon with its image (and a clean placeholder when no image exists).
- Finds what it evolves into using the evolution links in the data.
- Compares base stats **before vs. after**, stat by stat, with the deltas highlighted.
- Gives a plain-language **recommendation** — Evolve / Your call / Reconsider / Final form —
  and lists the reasoning behind it. No black box.

It handles the three shapes an evolution can take:
- **Linear** (Charmander → Charmeleon)
- **Branching** (Eevee → 8 options, ranked by stat gain)
- **Terminal** (Venusaur — nothing to evolve into)

## The decision logic

"Should I evolve?" is a tradeoff, not a pure upgrade, so the recommendation weighs:

1. **Base stat total change** — the primary signal. A higher total → stronger Pokémon.
2. **Where the change lands** — the largest individual stat swing is surfaced.
3. **Type change** — evolving can shift typing, which changes matchups.
4. **Whether the evolved form evolves again** — so the user can plan ahead.

The logic is deliberately rule-based rather than an LLM call. On static hosting
(GitHub Pages) there's nowhere safe to store an API key, so a transparent rule engine
is both the more secure and the more *explainable* choice — which matters for a
decision-support tool. See "Notes for the writeup" below.

## Files

| File | Purpose |
|------|---------|
| `index.html` | Page structure |
| `style.css` | Styling |
| `app.js` | Search, decision engine, rendering |
| `pokemon-data.json` | Pre-processed from `pokemon.csv` (evolution graph + stats) |
| `build_data.py` | Regenerates the JSON from the CSV if the data changes |

Pokémon sprites are loaded by dex number from the public PokéAPI sprites CDN.

## Deploy to GitHub Pages

1. Create a new GitHub repository and upload all files in this folder to the root.
   ```bash
   git init
   git add .
   git commit -m "Pokémon evolution advisor"
   git branch -M main
   git remote add origin https://github.com/<you>/<repo>.git
   git push -u origin main
   ```
2. On GitHub: **Settings → Pages**.
3. Under **Source**, choose **Deploy from a branch**, pick `main` / `root`, save.
4. Wait ~1 minute. Your site is live at `https://<you>.github.io/<repo>/`.

## Run locally

Because the page fetches a JSON file, open it through a local server (not by
double-clicking the HTML file):

```bash
python3 -m http.server 8000
# then visit http://localhost:8000
```

## Notes for the writeup

A few points worth making in the report, since the course is about *AI in business*,
not web dev:

- **Framing the question as a model.** The real work was turning a fuzzy question
  ("should I evolve?") into measurable factors (stat total, stat spread, typing,
  future evolution). This is the same skill as building any decision-support tool.
- **Explainability vs. an LLM.** An LLM could *generate* the recommendation text,
  but it would be harder to audit and can't be safely keyed on static hosting.
  A rule engine gives a defensible, transparent answer — often preferable for
  business/accounting decisions where you must justify the "why".
- **Data quality drove the design.** The evolution links in the CSV
  (`evolves_from_species_id`, `evolution_chain_id`) are what make the tool possible;
  without them it couldn't answer the question at all.
- **Edge cases signal completeness.** Branching evolutions and missing images were
  handled explicitly rather than ignored.
