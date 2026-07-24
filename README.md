# 📄✨ PDF Heaven

**Easy‑peasy mobile PDF editor.** Open a PDF on your phone, add text, sign it
with your finger, delete pages you don't want, and save the result — all in the
browser. No account, no upload, no backend. Your file never leaves your device.

## Features

- **📂 Upload** any PDF from your phone (or computer)
- **🔤 Add text** — tap to place, then change the **font family** (Sans / Serif /
  Mono), **bold**, **color**, and **size**, and **drag** it anywhere
- **✍️ Signature** — draw your signature with a brush, pick ink color & thickness,
  then drop it on the page and drag/resize it
- **🗂️ Delete pages** — pick the pages you don't want and remove them
- **💾 Save** — everything is baked into a real PDF you can download & share

Built to feel smooth on a phone: big touch targets, drag with your finger,
pinch‑free resize handles, and a mobile‑first layout.

## How it works

100% client‑side. Two small libraries do the heavy lifting, and they're
**vendored locally** (in `assets/vendor/`) so the app works fully offline and
depends on no CDN:

| Library | Role |
|---|---|
| [PDF.js](https://mozilla.github.io/pdf.js/) | Renders each PDF page to a canvas so you can see & edit it |
| [pdf-lib](https://pdf-lib.js.org/) | Writes your text, signatures, and page changes back into a real PDF |

Edits are stored as **fractions of the page**, so they map cleanly onto the
PDF's true dimensions no matter your screen size or orientation.

## Run it

It's just static files — no build step.

**On your phone (recommended): host it free on GitHub Pages**

1. Push this repo to GitHub.
2. Repo → **Settings → Pages** → Source: *Deploy from a branch* → pick your
   branch and `/ (root)` → **Save**.
3. Open the published URL on your phone. Add it to your home screen for an
   app‑like experience (it has an icon and runs full‑screen).

**Locally**

Because the app loads `assets/`, open it through a tiny web server (not
`file://`):

```bash
# from the repo root
python3 -m http.server 8000
# then visit http://localhost:8000  (or your computer's LAN IP from your phone)
```

## Project layout

```
index.html            # markup + screens (landing, viewer, tools, modals)
assets/style.css      # mobile-first dark UI
assets/app.js         # all the logic (render, edit, sign, delete, save)
assets/vendor/        # pdf.js + pdf-lib (bundled locally, offline-ready)
```

## Notes & limits

- Text uses the standard PDF fonts (Helvetica / Times / Courier). Characters
  outside Latin‑1 (e.g. emoji, CJK) are substituted so a save never fails.
- The original PDF is never modified in place — you always get a new
  `‑edited.pdf`.
- Everything runs on your device; nothing is uploaded anywhere.
