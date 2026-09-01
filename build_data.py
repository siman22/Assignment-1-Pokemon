"""
Regenerate pokemon-data.json from pokemon.csv.
Run:  python3 build_data.py
Only needed if the source CSV changes.
"""
import csv, json, os

SRC = "pokemon.csv"
OUT = "pokemon-data.json"

def num(x):
    try: return int(x)
    except: return 0

rows = []
with open(SRC, newline="", encoding="utf-8") as f:
    for r in csv.DictReader(f):
        if num(r["id"]) >= 10000:   # skip alternate forms; keep main dex
            continue
        rows.append(r)

pokemon = {}
for r in rows:
    stats = {k: num(r[k]) for k in
             ["hp","attack","defense","special_attack","special_defense","speed"]}
    sid = num(r["species_id"])
    pokemon[sid] = {
        "id": num(r["id"]),
        "species_id": sid,
        "name": r["pokemon"],
        "type_1": r["type_1"],
        "type_2": None if r["type_2"] == "NA" else r["type_2"],
        "stats": stats,
        "bst": sum(stats.values()),
        "image": None if r["url_image"] == "NA" else r["url_image"],
        "evolves_from": None if r["evolves_from_species_id"] == "NA" else num(r["evolves_from_species_id"]),
        "chain": None if r["evolution_chain_id"] == "NA" else num(r["evolution_chain_id"]),
        "generation": num(r["generation_id"]),
        "color": r["color_1"] if r["color_1"] != "NA" else "#888888",
    }

# forward evolution map
into = {sid: [] for sid in pokemon}
for sid, rec in pokemon.items():
    ef = rec["evolves_from"]
    if ef in into:
        into[ef].append(sid)
for sid in pokemon:
    pokemon[sid]["evolves_into"] = sorted(into[sid])

out = [pokemon[s] for s in sorted(pokemon, key=lambda s: pokemon[s]["id"])]
with open(OUT, "w") as f:
    json.dump(out, f, separators=(",", ":"))
print(f"Wrote {OUT}: {len(out)} Pokémon, {round(os.path.getsize(OUT)/1024,1)} KB")
