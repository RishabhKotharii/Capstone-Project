"""Draw report charts with Pillow from the measured results (matplotlib is unavailable here)."""
import json
import math
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

OUT = Path(__file__).parent / "charts"
OUT.mkdir(exist_ok=True)
RES = Path("/home/rishabh/CapstoneProject/careerforge-ai/server/experiments/results")
FONT = "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf"
BOLD = "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf"
f = lambda s: ImageFont.truetype(FONT, s)
fb = lambda s: ImageFont.truetype(BOLD, s)
COLORS = ["#7f8c9a", "#2b6cb0", "#c05621", "#2f855a", "#805ad5"]

offline = json.loads((RES / "offline.json").read_text())
ai = json.loads((RES / "ai-eval.json").read_text())


def text_c(d, xy, s, font, fill="black"):
    w = d.textlength(s, font=font)
    d.text((xy[0] - w / 2, xy[1]), s, font=font, fill=fill)


def grouped_bars(name, title, cats, series, ymax, ylabel, fmt="{:.2f}"):
    W, H = 1800, 900
    L, R, T, B = 130, 40, 90, 190
    im = Image.new("RGB", (W, H), "white")
    d = ImageDraw.Draw(im)
    text_c(d, (W / 2, 20), title, fb(30))
    pw, ph = W - L - R, H - T - B
    for k in range(0, 6):
        v = ymax * k / 5
        y = T + ph - ph * v / ymax
        d.line([(L, y), (W - R, y)], fill="#dddddd", width=2)
        d.text((L - 70, y - 14), f"{v:g}", font=f(24), fill="black")
    d.line([(L, T), (L, T + ph)], fill="black", width=3)
    d.line([(L, T + ph), (W - R, T + ph)], fill="black", width=3)
    d.text((10, T - 50), ylabel, font=f(24), fill="black")
    gw = pw / len(cats)
    bw = gw * 0.75 / len(series)
    for i, c in enumerate(cats):
        x0 = L + i * gw + gw * 0.125
        for j, (sname, vals) in enumerate(series):
            v = vals[i]
            h = ph * v / ymax
            x = x0 + j * bw
            d.rectangle([x, T + ph - h, x + bw - 6, T + ph], fill=COLORS[j % len(COLORS)])
            text_c(d, (x + bw / 2 - 3, T + ph - h - 28), fmt.format(v), f(19))
        lines = c.split("\n")
        for n, line in enumerate(lines):
            text_c(d, (L + i * gw + gw / 2, T + ph + 12 + n * 28), line, f(23))
    x = L
    for j, (sname, _) in enumerate(series):
        d.rectangle([x, H - 55, x + 30, H - 25], fill=COLORS[j % len(COLORS)])
        d.text((x + 40, H - 57), sname, font=f(24), fill="black")
        x += 60 + d.textlength(sname, font=f(24)) + 40
    im.save(OUT / f"{name}.png")


# 1. grading comparison (E1 + A4)
cats = ["Non-answer", "Nonsense", "Off-topic", "On-topic,\nincorrect", "On-topic,\npartial", "On-topic,\ncomplete"]
keys = ["non-answer", "gibberish", "off-topic", "on-topic, incorrect", "on-topic, partial", "on-topic, complete"]
e1 = offline["E1_grading"]["categories"]
a4 = ai["A4_grading"]["byCategory"]
grouped_bars(
    "chart-grading",
    "Mean score by answer category (n = 40 each)",
    cats,
    [
        ("Earlier rule-based grader", [e1[k]["legacyMean"] for k in keys]),
        ("Proposed rule-based grader", [e1[k]["proposedMean"] for k in keys]),
        ("Model grading (A4)", [a4[k]["aiMean"] for k in keys]),
    ],
    10,
    "Score / 10",
)

# 2. quiz rule: share finishing at the level that matches ability, and settling attempt
orig = offline["E3_adaptiveQuiz"]["byAbility"]
hyst = offline["E3b_adaptiveQuizHysteresis"]["byAbility"]
abil = ["0.3", "0.5", "0.7", "0.9"]
grouped_bars(
    "chart-quiz-settle",
    "Mean attempt at which the difficulty level settled (lower is better)",
    [f"Ability {a}" for a in abil],
    [
        ("Original rule", [orig[a]["meanAttemptToSettle"] for a in abil]),
        ("With hysteresis", [hyst[a]["meanAttemptToSettle"] for a in abil]),
    ],
    10,
    "Attempt",
)
grouped_bars(
    "chart-quiz-hard",
    "Strong learners (ability 0.9): final difficulty level after 10 quizzes",
    ["Easy", "Medium", "Hard"],
    [
        ("Original rule", [round(orig["0.9"]["finalLevel"][k] * 100) for k in ["easy", "medium", "hard"]]),
        ("With hysteresis", [round(hyst["0.9"]["finalLevel"][k] * 100) for k in ["easy", "medium", "hard"]]),
    ],
    100,
    "% of learners",
    fmt="{:.0f}%",
)

# 3. model request latency by task (A1-A4)
tasks = ai["requestsByTask"]
order = [("jd_parse", "JD analysis"), ("resume_tailor", "Resume\ntailoring"), ("quiz_generate", "Quiz generation\n(13 questions)"),
         ("quiz_verify", "Quiz\nverification"), ("interview_grade", "Answer\ngrading")]
grouped_bars(
    "chart-latency",
    "Model request time (seconds), reported run of A1-A4",
    [lbl for _, lbl in order],
    [
        ("Median", [tasks[k]["medianMs"] / 1000 for k, _ in order]),
        ("95th percentile", [tasks[k]["p95Ms"] / 1000 for k, _ in order]),
    ],
    60,
    "Seconds",
    fmt="{:.1f}",
)


# 4. pie: tailored resume lines (A2)
def pie(name, title, parts):
    W, H = 1900, 900
    im = Image.new("RGB", (W, H), "white")
    d = ImageDraw.Draw(im)
    text_c(d, (W / 2, 20), title, fb(30))
    total = sum(v for _, v in parts)
    box = [120, 120, 820, 820]
    start = -90
    for i, (lbl, v) in enumerate(parts):
        ext = 360 * v / total
        d.pieslice(box, start, start + ext, fill=COLORS[i % len(COLORS)], outline="white", width=3)
        start += ext
    y = 250
    for i, (lbl, v) in enumerate(parts):
        d.rectangle([900, y, 940, y + 40], fill=COLORS[i % len(COLORS)])
        d.text((960, y + 2), f"{lbl}: {v} ({100 * v / total:.1f}%)", font=f(28), fill="black")
        y += 80
    im.save(OUT / f"{name}.png")


g = ai["A2_resumeGrounding"]
pie(
    "chart-grounding",
    f"Grounding check decisions on {g['linesGenerated']} tailored resume lines (A2)",
    [("Accepted", g["accepted"]), ("Rejected: unsupported for the item", 4),
     ("Rejected: generalisation", 3), ("Rejected: same fact, other words", 6)],
)
assert g["rejected"] == 13


# 5. Gantt chart of the planned schedule (weeks)
def gantt(name, title, rows, weeks):
    W, H = 1900, 120 + 70 * len(rows) + 80
    L, T = 620, 100
    im = Image.new("RGB", (W, H), "white")
    d = ImageDraw.Draw(im)
    text_c(d, (W / 2, 20), title, fb(30))
    cw = (W - L - 40) / weeks
    for w in range(weeks + 1):
        x = L + w * cw
        d.line([(x, T), (x, T + 70 * len(rows))], fill="#e2e2e2", width=1)
        if w < weeks and w % 2 == 0:
            d.text((x + 4, T - 35), f"W{w + 1}", font=f(20), fill="black")
    for i, (lbl, s, e) in enumerate(rows):
        y = T + i * 70
        d.text((20, y + 18), lbl, font=f(24), fill="black")
        d.rectangle([L + (s - 1) * cw, y + 14, L + e * cw, y + 54], fill=COLORS[1 + i % 4])
    im.save(OUT / f"{name}.png")


PLAN = [
    ("Problem study, literature survey", 1, 4),
    ("Requirements and synopsis", 3, 6),
    ("System and database design", 5, 8),
    ("Profile, JD parsing, resume", 7, 15),
    ("Mock interview, quiz engine", 9, 17),
    ("Roadmap, role fit, projects", 9, 17),
    ("AI gateway and integration", 13, 19),
    ("Testing and evaluation", 16, 21),
    ("Deployment set-up", 18, 21),
    ("Paper, report, documentation", 19, 24),
]
gantt("chart-gantt", "Project schedule by phase (weeks)", PLAN, 24)
print(json.dumps(PLAN))
print(sorted(p.name for p in OUT.iterdir()))
