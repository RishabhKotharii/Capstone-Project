"""Dependency-light taxonomy matching shared by the NLP service and unit tests."""
from pathlib import Path
import json
import re

TAXONOMY = json.loads((Path(__file__).parent / "skills_taxonomy.json").read_text())


def normalized(text: str) -> str:
    text = re.sub(r"\br\s*&\s*d\b", " research and development ", text.lower())
    text = re.sub(r"(?<!\w)\.|\.(?!\w)", " ", text)
    return re.sub(r"[^a-z0-9+#.]", " ", text).strip()


def normalized_matches(text: str) -> set[str]:
    """Match canonical skill labels and aliases with whole-phrase boundaries."""
    haystack = " " + normalized(text) + " "
    found: set[str] = set()
    for item in TAXONOMY:
        aliases = [item["name"], *item.get("aliases", [])]
        if any(" " + normalized(alias) + " " in haystack for alias in aliases):
            found.add(item["name"])
    return found


_ALIAS_INDEX: dict[str, str] = {}
for _item in TAXONOMY:
    for _alias in [_item["name"], *_item.get("aliases", [])]:
        if _alias.strip():
            _ALIAS_INDEX.setdefault(normalized(_alias), _item["name"])


def canonical_skill(label: str) -> str | None:
    """Map a free-text skill label to its canonical taxonomy name, or None if unknown.

    Exact alias matches win. Short phrases that contain exactly one known skill
    (e.g. "React.js framework") map to that skill; anything ambiguous stays unmapped.
    """
    key = normalized(label)
    if not key:
        return None
    if key in _ALIAS_INDEX:
        return _ALIAS_INDEX[key]
    if len(key.split()) <= 4:
        found = normalized_matches(label)
        if len(found) == 1:
            return next(iter(found))
    return None
