# CineSchedule Studio — 4:5 Theater Showtime Poster Builder

A sleek, zero-dependency Python + HTML5 Canvas web application for theaters and cinemas to build **4:5 portrait movie schedule graphics** ready for Instagram, WhatsApp, lobby displays, and social media.

## Features

- **TMDB Movie Search & Poster Fetching**: Search movies on TMDB, browse *Now Playing*, auto-fetch movie titles, ratings, runtime, language, and switch between all available TMDB posters.
- **Custom Poster Upload**: Upload your own `.png`, `.jpg`, or `.webp` poster for any movie (ideal when a TMDB poster is unavailable or when using localized posters), or add completely custom movies.
- **Multiple Movies & Show Timings**: Add, reorder, toggle visibility, and manage multiple movies with flexible showtime pills (quick-add presets or custom text like `7:30 PM (IMAX)`).
- **Minimal Header, Footer & `.png` Overlays**:
  - Minimal text header (Theater name, screens/location, date badge, optional theater logo) and footer (address, booking URL, notes).
  - Upload transparent `.png` header/footer banners OR a **full 4:5 `.png` frame overlay** that sits cleanly over the entire schedule.
- **Smart 4:5 Layouts & Themes**:
  - *Auto* smart layout adapts for 1 to 9+ movies, or choose *Editorial Rows*, *2-Column Grid*, *3-Column Grid*, or *Spotlight + Grid*.
  - 4 curated themes (*Midnight Cinema*, *Editorial Minimal*, *Neon Marquee*, *Velvet Premiere*) + full *Custom Colors* & optional background image.
- **Instant 4:5 Export (`.png` / `.jpg`)**:
  - Export directly to your local device in exact **4:5 ratio** (`1080 × 1350` Standard or `2160 × 2700` Ultra HD 2×) as lossless `.png` or quality-controlled `.jpg`.
  - Same-origin Python image proxy prevents HTML5 Canvas CORS tainting when exporting TMDB posters.

## Quick Start

1. **Requirements**: Python 3.10+ (no external `pip` packages required).
2. **Optional — Configure TMDB API Key**:
   - Copy `.env.example` to `.env` and add your free TMDB v3 API Key or v4 Read Access Token from [themoviedb.org/settings/api](https://www.themoviedb.org/settings/api).
   - Or simply enter your TMDB key directly inside the web app via the **TMDB Key** button in the top bar.
3. **Run the server**:
   ```bash
   python app.py
   ```
4. Open [http://127.0.0.1:8000](http://127.0.0.1:8000) in your browser.

## Running Tests

```bash
python -m unittest discover -s tests -v
```
