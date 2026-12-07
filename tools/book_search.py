"""Search the extracted book text (sentences and figure captions).

Usage:  python tools/book_search.py "Neptune && winds" "Fig 27.11" "white dwarf && teaspoon|tons #5"

Each argument is one query. Parts joined by && must ALL match the same sentence;
each part is a case-insensitive regular expression (so a|b means a or b).
End a query with #N to show up to N matches (default 3).
Each result shows [section number] and the text around the first match.
"""
import json
import os
import re
import sys

sys.stdout.reconfigure(encoding="utf-8")
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sections = json.load(open(os.path.join(ROOT, "build", "sections.json"), encoding="utf-8"))

sentences = []
for s in sections:
    body = s["text"].replace("\n", " ")
    parts = re.split(r"(?<=[.!?])\s+(?=[A-Z(“])", body)
    parts += [f"[Fig {f['id']}] {f['title']}. {f['caption']}" for f in s["figures"]]
    sentences += [(s["id"], p) for p in parts]

for query in sys.argv[1:]:
    limit = 3
    m = re.search(r"#(\d+)\s*$", query)
    if m:
        limit, query = int(m.group(1)), query[:m.start()]
    pats = [p.strip() for p in query.split("&&") if p.strip()]
    hits = [(sid, text) for sid, text in sentences if all(re.search(p, text, re.I) for p in pats)]
    print(f"\n## {query.strip()}  ({len(hits)} matches)")
    for sid, text in hits[:limit]:
        start = max(0, re.search(pats[0], text, re.I).start() - 150)
        print(f"   [{sid}] {'…' if start else ''}{text[start:start + 450]}")
