#!/usr/bin/env python3
"""Pack local bard spell and college JSON into the private catalog format."""

import argparse
import json
import re
from pathlib import Path

SAMPLE_SPELLS = {
    "Vicious Mockery", "Minor Illusion", "Mage Hand", "Healing Word", "Faerie Fire",
    "Tasha's Hideous Laughter", "Suggestion", "Invisibility", "Shatter",
    "Hypnotic Pattern", "Dispel Magic", "Plant Growth",
}
ROLLS = {"Cure Wounds": "{level}d8{cha}", "Healing Word": "{level}d4{cha}", "Sleep": "{sleepDice}d8"}
ADDITIONAL_SPELLS = {"Command", "Silvery Barbs", "Skywrite", "Slow"}


def build_catalog(spells_dir: Path, colleges_dir: Path) -> dict:
    spells, known = [], []
    for level in range(4):
        filename = f"level_{level or 'cantrip'}.json"
        entries = json.loads((spells_dir / filename).read_text(encoding="utf-8"))
        for entry in entries:
            page_text = entry["page_content"]
            name = entry["name"]
            if (
                (not page_text.startswith("Source: Player's Handbook") or "Bard (Optional)" in page_text)
                and name not in ADDITIONAL_SPELLS
            ):
                continue
            description = re.split(r"\s+Spell Lists\.|\s+window\[", page_text, maxsplit=1)[0]
            if name.replace("’", "'") in SAMPLE_SPELLS:
                known.append(name)
            save = re.search(r"\b(Strength|Dexterity|Constitution|Intelligence|Wisdom|Charisma) saving throw", description, re.I)
            attack = re.search(r"\bmake a (?:ranged|melee) spell attack\b", description, re.I)
            spells.append({
                "name": name, "level": level, "url": entry["source_url"],
                "concentration": "concentration" in entry["duration"].lower(),
                "meta": " · ".join(entry[key] for key in ("casting_time", "range", "duration")),
                "description": description, "saveAbility": save[1].title() if save else None,
                "roll": ROLLS.get(name), "attackRoll": bool(attack), "ritual": entry.get("ritual", False),
            })

    colleges = {}
    for key in ("glamour", "eloquence"):
        college = json.loads((colleges_dir / f"{key}.json").read_text(encoding="utf-8"))
        features = []
        for feature in college["features"]:
            level = feature["level"]
            if level is None:
                match = re.search(r"\b(\d+)(?:st|nd|rd|th) level\b", feature["description"], re.I)
                level = int(match[1]) if match else None
            if level is not None and level <= 6:
                features.append({"name": feature["name"], "description": feature["description"].strip()})
        colleges[key] = {"name": college["name"], "features": features}
    return {"catalog": {"spells": spells, "known": known}, "colleges": colleges}


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--spells-dir", type=Path, default=Path.home() / "bard-spells")
    parser.add_argument("--colleges-dir", type=Path, default=Path.home() / "bard-eloquence")
    parser.add_argument("--races", type=Path, default=Path(__file__).resolve().parents[1] / "races.local.json")
    parser.add_argument("--output", type=Path, help="write JSON here; omit to print to stdout")
    args = parser.parse_args()
    catalog = build_catalog(args.spells_dir, args.colleges_dir)
    if args.races.is_file():
        catalog["races"] = json.loads(args.races.read_text(encoding="utf-8"))
    payload = json.dumps(catalog, ensure_ascii=False, indent=2) + "\n"
    if args.output:
        args.output.parent.mkdir(parents=True, exist_ok=True)
        args.output.write_text(payload, encoding="utf-8")
    else:
        print(payload, end="")


if __name__ == "__main__":
    main()
