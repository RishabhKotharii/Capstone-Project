from fastapi import FastAPI
from pydantic import BaseModel, Field
from spacy.matcher import PhraseMatcher
import re
from app.taxonomy import TAXONOMY, normalized_matches
try:
 import spacy
 try: nlp=spacy.load("en_core_web_sm")
 except OSError: nlp=spacy.blank("en")
except ImportError:
 nlp=None
app=FastAPI(title="CareerForge NLP",version="0.1.0")
matcher=PhraseMatcher(nlp.vocab, attr="LOWER") if nlp else None
if matcher:
 for item in TAXONOMY:
  patterns=[nlp.make_doc(a) for a in [item["name"],*item.get("aliases",[])] if a.strip()]
  if patterns: matcher.add(item["name"],patterns)
class TextBody(BaseModel): text:str=Field(min_length=1,max_length=200000)
def matches(text:str):
 found=normalized_matches(text)
 if matcher and nlp:
  doc=nlp(text)
  found.update(nlp.vocab.strings[match_id] for match_id,_,_ in matcher(doc))
 return sorted(found)
@app.get("/health")
def health(): return {"status":"ok","spacy_model":"en_core_web_sm" if nlp and nlp.meta.get("name")=="core_web_sm" else "blank-fallback","skills":len(TAXONOMY)}
@app.post("/extract-skills")
def extract(body:TextBody): return {"skills":matches(body.text)}
@app.post("/embed")
def embed(body:TextBody):
 tokens=re.findall(r"[a-zA-Z0-9+#.]+",body.text.lower()); vocab=sorted(set(tokens)); return {"model":"local-token-v1","embedding":[tokens.count(t)/max(len(tokens),1) for t in vocab],"terms":vocab}
@app.post("/similarity")
def similarity(payload:dict):
 a=payload.get("textA","");b=payload.get("textB","");sa=set(matches(a));sb=set(matches(b));union=sa|sb;return {"similarity":len(sa&sb)/len(union) if union else 0.0,"sharedSkills":sorted(sa&sb)}
