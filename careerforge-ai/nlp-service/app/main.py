from fastapi import FastAPI
from pydantic import BaseModel, Field
from app.taxonomy import TAXONOMY, canonical_skill, normalized_matches

try:
    import spacy
    from spacy.matcher import PhraseMatcher

    try:
        nlp = spacy.load("en_core_web_sm")
    except OSError:
        nlp = spacy.blank("en")
except ImportError:
    nlp = None

app = FastAPI(title="CareerForge NLP", version="0.1.0")

matcher = PhraseMatcher(nlp.vocab, attr="LOWER") if nlp else None
if matcher:
    for item in TAXONOMY:
        patterns = [nlp.make_doc(a) for a in [item["name"], *item.get("aliases", [])] if a.strip()]
        if patterns:
            matcher.add(item["name"], patterns)


class TextBody(BaseModel):
    text: str = Field(min_length=1, max_length=200000)


def matches(text: str) -> list[str]:
    found = normalized_matches(text)
    if matcher and nlp:
        doc = nlp(text)
        found.update(nlp.vocab.strings[match_id] for match_id, _, _ in matcher(doc))
    return sorted(found)


@app.get("/health")
def health():
    model = "en_core_web_sm" if nlp and nlp.meta.get("name") == "core_web_sm" else "blank-fallback"
    return {"status": "ok", "spacy_model": model, "skills": len(TAXONOMY)}


@app.post("/extract-skills")
def extract(body: TextBody):
    return {"skills": matches(body.text)}


class SkillsBody(BaseModel):
    skills: list[str] = Field(max_length=300)


@app.post("/canonicalize")
def canonicalize(body: SkillsBody):
    return {"skills": [{"input": s, "canonical": canonical_skill(s)} for s in body.skills]}
