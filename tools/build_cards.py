"""Turn content/cards-*.txt into public/cards.json and copy the pictures
that the cards use into public/img.

Usage:  python tools/build_cards.py

Card file format (blank line between cards):

    ## Topic name | emoji
    @ 1.5 | Card title            <- 1.5 = figure number in the book
    One short paragraph.
    ! Optional "wow" fact.
    ? Optional "what scientists think" line (for mystery cards).

    @vs 4.24 | This vs. That
    A | emoji Name | text
    B | emoji Name | text
    = One-line summary.
"""
import glob
import json
import os
import re
import shutil
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
BUILD = os.path.join(ROOT, "build")
PUBLIC = os.path.join(ROOT, "public")
IMG = os.path.join(PUBLIC, "img")

with open(os.path.join(BUILD, "sections.json"), encoding="utf-8") as fh:
    figs = {f["id"]: dict(f, sec=f"{s['id']} {s['title']}") for s in json.load(fh) for f in s["figures"]}

cards, topics, errors = [], [], []
topic = None
for path in sorted(glob.glob(os.path.join(ROOT, "content", "cards-*.txt"))):
    card = None
    with open(path, encoding="utf-8") as fh:
        for n, raw in enumerate(fh, 1):
            line = raw.strip()
            where = f"{os.path.basename(path)}:{n}"
            if not line:
                card = None
            elif line.startswith("## "):
                name, emoji = [p.strip() for p in line[3:].split("|")]
                topic = {"id": len(topics), "name": name, "emoji": emoji}
                topics.append(topic)
            elif line.startswith("@"):
                head, title = [p.strip() for p in line.split("|", 1)]
                kind, fig = head.split()
                slug = re.sub(r"[^a-z0-9]+", "-", title.lower()).strip("-")
                if any(c["id"] == slug for c in cards):
                    errors.append(f"{where}: two cards are called '{title}'")
                card = {"id": slug, "topic": topic["id"],
                        "type": "vs" if kind == "@vs" else "fact", "title": title}
                f = figs.get(fig)
                if f is None:
                    errors.append(f"{where}: no figure {fig}")
                else:
                    card.update(img=f["img"], w=f["w"], h=f["h"],
                                imgTitle=f["title"], credit=f["credit"], fig=fig, sec=f["sec"])
                cards.append(card)
            elif card is None:
                errors.append(f"{where}: text outside a card")
            elif line[:2] in ("A ", "B ") and card["type"] == "vs":
                _, name, text = [p.strip() for p in line.split("|", 2)]
                card.setdefault("sides", []).append({"name": name, "text": text})
            elif line.startswith("="):
                card["sum"] = line[1:].strip()
            elif line.startswith("!"):
                card["wow"] = line[1:].strip()
            elif line.startswith("?"):
                card["idea"] = line[1:].strip()
            else:
                card["text"] = (card.get("text", "") + " " + line).strip()

for c in cards:
    ok = len(c.get("sides", [])) == 2 if c["type"] == "vs" else bool(c.get("text"))
    if not ok:
        errors.append(f"card '{c['title']}' is incomplete")
if errors:
    sys.exit("\n".join(errors))

if os.path.isdir(IMG):
    shutil.rmtree(IMG)
os.makedirs(IMG)
used = sorted({c["img"] for c in cards})
for fn in used:
    shutil.copyfile(os.path.join(BUILD, "figures", fn), os.path.join(IMG, fn))

with open(os.path.join(PUBLIC, "cards.json"), "w", encoding="utf-8") as fh:
    json.dump({"topics": topics, "cards": cards}, fh, ensure_ascii=False, indent=1)

size = sum(os.path.getsize(os.path.join(IMG, f)) for f in used) / 1e6
print(f"{len(cards)} cards, {len(topics)} topics, {len(used)} pictures ({size:.1f} MB)")
