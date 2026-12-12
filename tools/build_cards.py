"""Turn content/cards-*.txt into public/cards.json and copy the pictures
that the cards use into public/img.

Usage:  python tools/build_cards.py

Spanish: content/es/cards-*.txt holds the same cards in the same order, translated
(same figure numbers), and becomes public/cards-es.json.

Card file format (blank line between cards):

    ## Topic name | emoji
    @ 1.5 | Card title            <- 1.5 = figure number in the book
                                     (or a picture name from content/extra/extra.json)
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

# Pictures that are not from the book (for example NASA news images): content/extra/extra.json
EXTRA = os.path.join(ROOT, "content", "extra")
extra = {}
if os.path.isfile(os.path.join(EXTRA, "extra.json")):
    with open(os.path.join(EXTRA, "extra.json"), encoding="utf-8") as fh:
        extra = json.load(fh)

errors = []


def parse(folder):
    """Read every cards-*.txt in a folder and return (topics, cards)."""
    cards, topics = [], []
    topic = None
    for path in sorted(glob.glob(os.path.join(folder, "cards-*.txt"))):
        card = None
        with open(path, encoding="utf-8") as fh:
            for n, raw in enumerate(fh, 1):
                line = raw.strip()
                where = f"{os.path.relpath(path, ROOT)}:{n}"
                if not line:
                    card = None
                elif line.startswith("## "):
                    name, emoji = [p.strip() for p in line[3:].split("|")]
                    topic = {"id": len(topics), "name": name, "emoji": emoji}
                    topics.append(topic)
                elif line.startswith("@"):
                    head, title = [p.strip() for p in line.split("|", 1)]
                    kind, fig = head.split()
                    # The id comes from the title, so links to a card keep working when cards are added.
                    slug = re.sub(r"[^a-z0-9]+", "-", title.lower()).strip("-")
                    card = {"id": slug, "topic": topic["id"],
                            "type": "vs" if kind == "@vs" else "fact", "title": title}
                    f = figs.get(fig)
                    x = extra.get(fig)
                    if x is not None:
                        card.update(img=x["img"], w=x["w"], h=x["h"], imgTitle=x["title"],
                                    credit=x["credit"], src=x["source"])
                        if x.get("pictureOnly"):
                            card["picOnly"] = True  # text is from the book; only the picture is from elsewhere
                    elif f is None:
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
            errors.append(f"{os.path.relpath(folder, ROOT)}: card '{c['title']}' is incomplete")
    return topics, cards


def save(name, topics, cards):
    with open(os.path.join(PUBLIC, name), "w", encoding="utf-8") as fh:
        json.dump({"topics": topics, "cards": cards}, fh, ensure_ascii=False, indent=1)


topics, cards = parse(os.path.join(ROOT, "content"))
ids = [c["id"] for c in cards]
for i in sorted({i for i in ids if ids.count(i) > 1}):
    errors.append(f"two cards are called '{i}'")

# Spanish: content/es/ holds the same cards, in the same order, translated.
es_dir = os.path.join(ROOT, "content", "es")
es_topics, es_cards = parse(es_dir) if os.path.isdir(es_dir) else ([], [])
if es_cards:
    if len(es_cards) != len(cards) or len(es_topics) != len(topics):
        errors.append(f"Spanish has {len(es_cards)} cards / {len(es_topics)} topics, "
                      f"English has {len(cards)} / {len(topics)}")
    for en, es in zip(cards, es_cards):
        same = all(en.get(k) == es.get(k) for k in ("fig", "img", "type", "topic"))
        same = same and all(bool(en.get(k)) == bool(es.get(k)) for k in ("wow", "idea", "sum"))
        if not same:
            errors.append(f"Spanish card '{es['title']}' does not match English card '{en['title']}'")
        es["id"] = en["id"]  # same id in both languages, so a shared link opens in either

if errors:
    sys.exit(chr(10).join(errors))

if os.path.isdir(IMG):
    shutil.rmtree(IMG)
os.makedirs(IMG)
used = sorted({c["img"] for c in cards})
for fn in used:
    folder = EXTRA if os.path.isfile(os.path.join(EXTRA, fn)) else os.path.join(BUILD, "figures")
    shutil.copyfile(os.path.join(folder, fn), os.path.join(IMG, fn))

save("cards.json", topics, cards)
if es_cards:
    save("cards-es.json", es_topics, es_cards)

size = sum(os.path.getsize(os.path.join(IMG, f)) for f in used) / 1e6
print(f"{len(cards)} cards, {len(topics)} topics, {len(used)} pictures ({size:.1f} MB)"
      + (f", Spanish: {len(es_cards)} cards" if es_cards else ""))
