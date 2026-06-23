# Offline Card Tracker

Static single-page sports card tracker for GitHub Pages.

## Files

- `index.html` - app shell
- `styles.css` - styles and status colors
- `app.js` - tree UI, statuses, import/export, needed list
- `data/cards.json` - player/card data

## Hosting on GitHub Pages

Push these files to a GitHub repo, then enable GitHub Pages for the repo.

## Data model notes

The imported TCDB list was parsed into `data/cards.json`.

Tree structure:

`year -> setName -> cardNumber -> card/variant`

Statuses:

- `needed`
- `watching`
- `offer-sent`
- `bought`
- `own`

Serial tracking:

Cards with `SN100` or lower were expanded into individual serial numbers.
Cards with larger print runs stay card-level to keep the app manageable.
Change `serialTrackingLimit` in `data/cards.json` if you want a different threshold.

## Editing workflow

The app stores changed statuses in browser localStorage while you use it.
Use **Export JSON** to download the updated data file, then replace `data/cards.json` in GitHub.

## Run Locally

From inside the project folder:

```bash
cd /home/joe/projects/offline-card-tracker
python3 -m http.server 8001
```
