"""Two-pass build: generate the report, read real page numbers from the PDF, regenerate."""
import json
import re
import subprocess
import sys
from pathlib import Path

HERE = Path(__file__).parent
SOFFICE = "/home/rishabh/.claude/skills/synced/e45bb2ca-8bb0-4870-9e67-9de058e50a25_f3e4de56-01dd-4530-ac7f-e3359789f770/docx/scripts/office/soffice.py"
DOCX = HERE / "report.docx"
PDF = HERE / "report.pdf"


def run(cmd):
    r = subprocess.run(cmd, cwd=HERE, capture_output=True, text=True)
    if r.returncode:
        sys.exit(f"failed: {cmd}\n{r.stdout}\n{r.stderr}")
    return r.stdout


def render():
    run(["node", "gen.js", str(DOCX)])
    run(["python3", SOFFICE, "--headless", "--convert-to", "pdf", "--outdir", str(HERE), str(DOCX)])
    n = int(re.search(r"Pages:\s+(\d+)", run(["pdfinfo", str(PDF)])).group(1))
    pages = [run(["pdftotext", "-layout", "-f", str(i), "-l", str(i), str(PDF), "-"]) for i in range(1, n + 1)]
    return pages


def locate(pages):
    norm = [re.sub(r"\s+", " ", p) for p in pages]
    lines = [[l.strip() for l in p.splitlines()] for p in pages]
    ch1 = next(i for i, ls in enumerate(lines) if "Chapter 1" in ls)
    out = {}
    # front matter: physical page 3 is roman I
    for key, title in [("fm:abstract", "Abstract"), ("fm:lof", "List of Figures"), ("fm:lot", "List of Tables")]:
        i = next(i for i in range(2, ch1) if title in lines[i])
        out[key] = ["I", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX", "X", "XI", "XII"][i - 2]
    reg = json.loads((HERE / "registry.json").read_text())
    start = ch1
    missing = []
    for r in reg:
        found = None
        for i in range(start, len(pages)):
            if r["kind"] == "h1":
                if any(re.fullmatch(r["search"], l) for l in lines[i]):
                    found = i
                    break
            elif r["search"] in norm[i]:
                found = i
                break
        if found is None:
            missing.append(r["key"])
            continue
        out[r["key"]] = found - ch1 + 1
        start = found
    return out, missing, len(pages), ch1


pages = render()
nums, missing, n, ch1 = locate(pages)
(HERE / "pages.json").write_text(json.dumps(nums, indent=1))
pages = render()
nums2, missing2, n2, ch1b = locate(pages)
stable = nums == nums2
if not stable:
    (HERE / "pages.json").write_text(json.dumps(nums2, indent=1))
    pages = render()
    nums3, missing2, n2, _ = locate(pages)
    stable = nums2 == nums3
print(json.dumps({"pdfPages": n2, "chapter1PhysicalPage": ch1b + 1, "bodyPages": n2 - ch1b,
                  "missing": missing2, "stable": stable}, indent=1))
