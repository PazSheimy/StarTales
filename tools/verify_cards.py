"""Fact-check helper: for every sentence of every card, find the passage in the
book that best matches it, and flag numbers that the passage does not contain.

Usage:  python tools/verify_cards.py            (after build_cards.py)

Writes build/verify-<n>.txt, one per content/cards-<n>.txt file, to be read by a person.
"""
import glob
import json
import math
import os
import re
from collections import Counter

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SKIP = ("For Further Exploration", "Collaborative Group Activities", "Key Terms")
STOP = set("""the a an and or but of to in on at for with from by is are was were be been it its this that
these those as than then so not no very more most much many can could would will just also about into over
under up out there their they them we you your our his her he she has have had do does did one two three
which who what when where how why all some any each every other only even still own same such both few
called made make makes like get gets got about than after before because while during between through""".split())

sections = json.load(open(os.path.join(ROOT, "build", "sections.json"), encoding="utf-8"))


def tokens(text):
    text = text.lower().replace("’", "'")
    text = re.sub(r"(?<=\d),(?=\d{3})", "", text)
    out = []
    for t in re.findall(r"\d+(?:\.\d+)?|[a-z][a-z'\-]+", text):
        if t[0].isdigit():
            out.append(t)
        elif len(t) > 2 and t not in STOP:
            out.append(re.sub(r"(ies|es|s|ing|ed)$", "", t) if len(t) > 5 else t)
    return out


# ---- book passages: sentences from the text and the figure captions ----
passages = []  # (section id, chapter, text, token set)
for s in sections:
    if s["title"] in SKIP or s["chapter"] > 30:
        continue
    body = re.sub(r"\n(?!## )", " ", s["text"])
    body = re.sub(r"\n?## [^\n]*\n?", " ", body)
    chunks = re.split(r"(?<=[.!?])\s+(?=[A-Z(“])", body)
    chunks += [f"[Fig {f['id']}] {f['title']}. {f['caption']}" for f in s["figures"]]
    for c in chunks:
        c = c.strip()
        if len(c) > 25 and not c.startswith("Learning Objectives"):
            passages.append((s["id"], s["chapter"], c, set(tokens(c))))

df = Counter(t for p in passages for t in p[3])
N = len(passages)
idf = {t: math.log(N / n) for t, n in df.items()}
by_token = {}
for i, p in enumerate(passages):
    for t in p[3]:
        by_token.setdefault(t, []).append(i)
chapter_tokens = {}
for p in passages:
    chapter_tokens.setdefault(p[1], set()).update(p[3])


def best(sentence, chapter):
    toks = set(tokens(sentence))
    scores = Counter()
    for t in toks:
        w = idf.get(t, 0) * (2 if t[0].isdigit() else 1)
        for i in by_token.get(t, ()):
            scores[i] += w
    def final(i):
        p = passages[i]
        return scores[i] / (1 + len(p[3]) / 60) * (1.25 if p[1] == chapter else 1)
    ranked = sorted(scores, key=lambda i: -final(i))
    return toks, [passages[i] for i in ranked[:2]]


def snippet(text, toks, width=180):
    low = text.lower()
    pos = [m.start() for t in toks if len(t) > 3 for m in re.finditer(re.escape(t), low)]
    if not pos or len(text) <= width:
        return text[:width]
    start = max(0, max(pos, key=lambda p: sum(1 for q in pos if p <= q < p + width)) - 30)
    return ("…" if start else "") + text[start:start + width]


def check(sentence, chapter, out):
    toks, hits = best(sentence, chapter)
    if len(toks) < 3:
        return
    nums = [t for t in toks if t[0].isdigit()]
    out.append("> " + sentence)
    for h in hits[:1]:
        out.append(f"    [{h[0]}] {snippet(h[2], toks)}")
    found = set().union(*[h[3] for h in hits]) if hits else set()
    miss = [n for n in nums if n not in found]
    if miss:
        elsewhere = [n for n in miss if n in chapter_tokens.get(chapter, ())]
        out.append(f"    !! numbers not matched: {miss}" + (f" (but in chapter: {elsewhere})" if elsewhere else ""))


data = json.load(open(os.path.join(ROOT, "public", "cards.json"), encoding="utf-8"))
cards = {c["title"]: c for c in data["cards"]}
split = lambda t: [s for s in re.split(r"(?<=[.!?])\s+", t) if s]

for path in sorted(glob.glob(os.path.join(ROOT, "content", "cards-*.txt"))):
    out = []
    for line in open(path, encoding="utf-8"):
        if not line.startswith("@"):
            continue
        c = cards[line.split("|", 1)[1].strip()]
        ch = int(c["fig"].split(".")[0])
        out.append(f"\n### {c['title']}  (fig {c['fig']}: {c['imgTitle']})")
        texts = [c.get("text", "")] + [s["text"] for s in c.get("sides", [])] + [c.get("sum", ""), c.get("wow", ""), c.get("idea", "")]
        for t in texts:
            for sent in split(t):
                check(sent, ch, out)
    name = os.path.basename(path).replace("cards", "verify")
    open(os.path.join(ROOT, "build", name), "w", encoding="utf-8").write("\n".join(out))
    print(name, len(out), "lines")
