# CineSchedule Studio — 4:5 Theater Showtime Poster Builder

A sleek, zero-dependency Python + HTML5 Canvas web application for theaters and cinemas to build **4:5 portrait movie schedule graphics** ready for Instagram, WhatsApp, lobby displays, and social media.

## Features

- **TMDB Movie Search & Poster Fetching**: Search movies on TMDB, browse *Now Playing*, auto-fetch movie titles, ratings, runtime, full language names (`Tamil`, `Telugu`, `English`, etc.), and switch between all available TMDB posters.
- **Custom Poster Upload & DCI-FLAT Tag**: Upload your own `.png`, `.jpg`, or `.webp` poster for any movie (ideal when a TMDB poster is unavailable or regional), select `2D` / `3D` / `IMAX` / `4DX`, and toggle the bright yellow **`FLAT RATIO`** badge on the top-right corner of the poster.
- **Multiple Movies & Show Timings**: Add, reorder, toggle visibility, and manage multiple movies with auto-adjusted, large legible showtime pills (symmetrical 2-column pills inside grid cards).
- **Centered Header, Date Range & Branded Footer**:
  - Centered theater name + optional logo, subtitle, and **From Date → Optional End Date** schedule pill, with customizable letter spacing, horizontal gap, and vertical gap.
  - Bottom-left official **BookMyShow** logo + `"Book your tickets now"`, bottom-right **Follow us on Instagram** + configurable `@handle` (with font size and color controls), or upload transparent `.png` header/footer/full-frame overlays.
- **Smart 4:5 Layouts, Themes & Auto Poster Gradient**:
  - Layouts: `Auto (Smart Fit)`, `2 Movies • 2 Columns Only`, `2 Movies • 2 Rows (Poster + Timings Below)`, `4 Movies • 2 Columns × 2 Rows (2×2 Grid)`, `Editorial Rows`, `Poster Grid (2/3 Columns)`, and `Spotlight + Grid`.
  - Background gradient automatically adapts to the 1st movie's poster in `Auto` mode, or choose preset/custom gradients and 10 display fonts.
- **Shareable JSON Presets & 4:5 Export (`.png` / `.jpg`)**:
  - Export and import complete theater setups as `.json` preset files.
  - Export directly to your local device in exact **4:5 ratio** (`1080 × 1350` Standard or `2160 × 2700` Ultra HD 2×) as `.png` or `.jpg`.

## Quick Start (Local)

1. **Requirements**: Python 3.10+ (no external `pip` packages required).
2. **Optional — Configure TMDB API Key**:
   - Copy `.env.example` to `.env` and add your free TMDB v3 API Key or v4 Read Access Token from [themoviedb.org/settings/api](https://www.themoviedb.org/settings/api).
   - Or enter your TMDB key directly inside the web app via the **Set TMDB Key** button in the top bar.
3. **Run the server**:
   ```bash
   python app.py
   ```
4. Open [http://127.0.0.1:8000](http://127.0.0.1:8000) in your browser.

---

## Deploy on PythonAnywhere (`pythonanywhere.com`)

This project includes a zero-dependency WSGI entry point ([`wsgi.py`](wsgi.py)) so it runs directly on PythonAnywhere without installing extra packages.

### 1. Clone the repository on PythonAnywhere

Open a **Bash console** in your PythonAnywhere dashboard and run:

```bash
git clone https://github.com/RorYin/MovieSchedule.git
cd MovieSchedule
```

### 2. (Optional) Configure your TMDB API Key

Create a `.env` file inside `/home/<your-username>/MovieSchedule`:

```bash
cp .env.example .env
nano .env
```

Set your key:

```env
TMDB_API_KEY=your_tmdb_v3_key_or_v4_read_access_token
```

Save and exit (`Ctrl+O`, `Enter`, `Ctrl+X`). You can also skip this step and enter your key later in the web UI via **Set TMDB Key**.

> **Note for Free PythonAnywhere Accounts:** PythonAnywhere free accounts restrict outbound server requests to a fixed allowlist of domains, which may block server-side requests to `api.themoviedb.org` and `image.tmdb.org`. On a **paid PythonAnywhere plan** (or if those domains are allowlisted), TMDB search and poster fetching work automatically. On a free plan, manual movie creation, custom poster uploads, PNG overlays, presets, and 4:5 PNG/JPG export all continue to work normally.

### 3. Create the Web App

1. Go to the **Web** tab in PythonAnywhere and click **Add a new web app**.
2. Choose your domain (`<your-username>.pythonanywhere.com`), click **Next**.
3. Select **Manual configuration** (not Flask/Django), then choose **Python 3.10** (or **3.11 / 3.12**).

### 4. Configure the WSGI File

1. In the **Web** tab, under **Code**, click the **WSGI configuration file** link (e.g. `/var/www/<your-username>_pythonanywhere_com_wsgi.py`).
2. Replace its contents with (updating `<your-username>` to your PythonAnywhere username):

```python
import os
import sys

project_home = "/home/<your-username>/MovieSchedule"
if project_home not in sys.path:
    sys.path.insert(0, project_home)

os.chdir(project_home)

from wsgi import application  # noqa: E402
```

3. Save the WSGI file.

### 5. (Recommended) Map Static Files

In the **Web** tab under **Static files**, add:

- **URL:** `/static/`
- **Directory:** `/home/<your-username>/MovieSchedule/static`

*(Even without this mapping, `wsgi.py` serves `/static/` files automatically, though PythonAnywhere's static mapping serves them faster.)*

### 6. Reload & Open

1. Click the green **Reload** button at the top of the **Web** tab.
2. Visit `https://<your-username>.pythonanywhere.com/`.

### Updating Your PythonAnywhere Deployment Later

In a PythonAnywhere **Bash console**:

```bash
cd ~/MovieSchedule
git pull origin main
```

Then click **Reload** in the **Web** tab.

---

## Running Tests

```bash
python -m unittest discover -s tests -v
```
