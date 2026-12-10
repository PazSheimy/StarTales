# 🔭 Star Tales

A scroll-and-learn astronomy app for kids: one picture and one short paragraph per card,
plus "What's the difference?" cards (nova vs. supernova, asteroid vs. comet, ...).

It is a plain static website: no server, no accounts, no costs. Saved cards and progress
are kept in the browser on each device.

## Try it on your computer

```
python -m http.server 8000 --directory public
```

Then open http://localhost:8000

## Put it online for free (GitHub Pages)

1. In the repository on github.com open **Settings > Pages**.
2. Under **Source** choose **GitHub Actions**.
3. Every push to `main` then publishes the `public` folder. The address appears under **Settings > Pages**.

## Add or change cards

The cards are plain text in `content/cards-*.txt` (the format is explained at the top of
`tools/build_cards.py`). After editing, run:

```
python tools/build_cards.py
```

### Spanish

The app has an EN/ES switch. The Spanish cards live in `content/es/cards-*.txt`: the same
cards, in the same order, with the same figure numbers. When you add or change an English
card, make the same change in the Spanish file, then run the build again (it stops with a
message if the two languages do not match).

### Pictures that are not from the book

News pictures (for example NASA releases) go in `content/extra/`, with their title, credit and
source listed in `content/extra/extra.json`. A card uses one by putting its name where the
figure number would go, for example `@ roman-orion | The Nearest Big Star Factory`.

To re-extract the pictures from the book (only needed once, takes about 5 minutes):

```
python tools/extract_book.py Full.pdf build
```

## Credits and license

Pictures and facts come from [*Astronomy* by OpenStax](https://openstax.org/details/books/astronomy)
(LibreTexts edition), licensed [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).
The text was shortened and rewritten for young readers. Individual picture credits are shown on each card.
