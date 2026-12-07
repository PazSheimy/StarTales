"""Extract sections, figure captions and figure images from the OpenStax
Astronomy PDF (LibreTexts edition).

Usage:  python -I tools/extract_book.py Full.pdf build

Writes build/sections.json and build/figures/<fig>.jpg
"""
import io
import json
import os
import re
import sys

import pdfplumber
from PIL import Image
from pypdf import PdfReader

pdf_path, out_dir = sys.argv[1], sys.argv[2]
fig_dir = os.path.join(out_dir, "figures")
os.makedirs(fig_dir, exist_ok=True)

HEAD_RE = re.compile(r"^(\d+)\.(\d+)(?:\.E)?: (.+)$")
FIG_RE = re.compile(r"^Figure (\d+)\.(\d+)\s*:?\s*(.*)$")
MAX_W = 1000

reader = PdfReader(pdf_path)
pdf = pdfplumber.open(pdf_path)

sections = []          # ordered
cur = None
seen_figs = set()


def save_image(page_index, name, fig_id):
    """Find the pypdf image called `name` on the page and save it as JPEG."""
    for im in reader.pages[page_index].images:
        if os.path.splitext(im.name)[0] == name:
            img = Image.open(io.BytesIO(im.data))
            if img.mode not in ("RGB", "L"):
                bg = Image.new("RGB", img.size, (255, 255, 255))
                rgba = img.convert("RGBA")
                bg.paste(rgba, mask=rgba.split()[3])
                img = bg
            img = img.convert("RGB")
            if img.width > MAX_W:
                img = img.resize((MAX_W, round(img.height * MAX_W / img.width)), Image.LANCZOS)
            fn = f"{fig_id}.jpg"
            img.save(os.path.join(fig_dir, fn), "JPEG", quality=80, optimize=True)
            return fn, img.width, img.height
    return None, 0, 0


for pi, page in enumerate(pdf.pages):
    try:
        lines = page.extract_text_lines()
    except Exception as e:  # keep going on odd pages
        print("page", pi + 1, "failed:", e, file=sys.stderr)
        continue
    images = [im for im in page.images if im["top"] > 45]  # skip header logo
    cap = None  # caption being accumulated
    for ln in lines:
        text = ln["text"].strip()
        if not text or not ln["chars"]:
            continue
        ch = ln["chars"][0]
        size, bold = ch["size"], "Bold" in ch["fontname"]
        if ln["top"] > 750:           # page footer
            continue
        m = HEAD_RE.match(text)
        if size > 15 and bold and m:
            cap = None
            sid = f"{m.group(1)}.{m.group(2)}"
            if cur is None or cur["id"] != sid:
                cur = {"id": sid, "chapter": int(m.group(1)), "title": m.group(3),
                       "page": pi + 1, "lines": [], "figures": []}
                sections.append(cur)
            continue
        if cur is None:
            continue
        fm = FIG_RE.match(text)
        if size < 8.8 and fm:
            fig_id = f"{fm.group(1)}.{fm.group(2)}"
            cap = None
            if fig_id in seen_figs:
                continue
            # image whose bottom edge sits just above this caption line
            best = None
            for im in images:
                gap = ln["top"] - im["bottom"]
                if -3 <= gap <= 25 and (best is None or gap < best[0]):
                    best = (gap, im)
            if best is None:
                continue
            im = best[1]
            w_pt, h_pt = im["x1"] - im["x0"], im["bottom"] - im["top"]
            if w_pt < 120 or h_pt < 60:
                continue
            fn, w, h = save_image(pi, im["name"], fig_id)
            if not fn:
                continue
            seen_figs.add(fig_id)
            cap = {"id": fig_id, "img": fn, "w": w, "h": h, "page": pi + 1, "caption": fm.group(3)}
            cur["figures"].append(cap)
            continue
        if size < 8.8 and cap is not None:
            cap["caption"] += " " + text
            continue
        cap = None
        if size > 8.8:
            cur["lines"].append(("## " + text) if (bold and size > 10) else text)
    if (pi + 1) % 100 == 0:
        print("page", pi + 1, "sections", len(sections), "figures", len(seen_figs), flush=True)

CREDIT_RE = re.compile(r"\(credit[^)]*:\s*(.*)\)\s*$")
for s in sections:
    s["text"] = "\n".join(s.pop("lines"))
    for f in s["figures"]:
        c = re.sub(r"\s+", " ", f["caption"]).strip()
        c = re.sub(r"\s*This page titled.*$", "", c)  # LibreTexts page footer
        cm = re.search(r"\((credit.*)\)\s*$", c)
        f["credit"] = cm.group(1) if cm else ""
        if cm:
            c = c[:cm.start()].strip()
        tm = re.match(r"^([^.]{3,80})\.\s*(.*)$", c)
        f["title"], f["caption"] = (tm.group(1), tm.group(2)) if tm else ("", c)

with open(os.path.join(out_dir, "sections.json"), "w", encoding="utf-8") as fh:
    json.dump(sections, fh, ensure_ascii=False, indent=1)
print("done:", len(sections), "sections,", len(seen_figs), "figures")
