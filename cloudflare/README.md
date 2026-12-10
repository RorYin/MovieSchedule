# TicketNew Cloudflare Worker Setup (PythonAnywhere Free Fix)

PythonAnywhere Free accounts restrict outbound server HTTP requests to their allowlist (which includes TMDB, but blocks `ticketnew.com`). Deploying this lightweight Cloudflare Worker lets your **browser** fetch TicketNew schedules as clean JSON with CORS enabled, then pass them directly into CineSchedule Studio for TMDB poster matching.

## 1. Deploy the Worker (Free Cloudflare Account)
1. Log in to [Cloudflare Dashboard](https://dash.cloudflare.com/) → **Workers & Pages** → **Create** → **Create Worker**.
2. Give it a name (e.g., `ticketnew-sync`) and click **Deploy**.
3. Click **Edit Code**, replace all contents with [`ticketnew-worker.js`](./ticketnew-worker.js), and click **Deploy**.
4. Copy your Worker URL, e.g. `https://ticketnew-sync.<your-subdomain>.workers.dev`.

## 2. Connect to CineSchedule Studio
Choose either option:
- **In the Web UI**: Open Grand Cinemas → **TicketNew Live Sync** → open **Cloudflare Worker / Manual Import** → paste your Worker URL and click **Save Worker URL**.
- **Or in `.env` on PythonAnywhere**:
  ```env
  TICKETNEW_WORKER_URL=https://ticketnew-sync.<your-subdomain>.workers.dev
  ```
  Then click **Reload** in PythonAnywhere's **Web** tab.

## 3. Standalone API Usage
You can also call the Worker directly from any script or frontend:
- **Latest shows**: `https://ticketnew-sync.<your-subdomain>.workers.dev/?url=https://ticketnew.com/movies/bengaluru/grand-cinemas-karnur-bus-stop-hosur-c/1015289`
- **Specific date**: add `&date=YYYY-MM-DD`
- **Smaller JSON without raw `__NEXT_DATA__`**: add `&includeNextData=0`
- **CORS fallback poster image proxy**: `https://ticketnew-sync.<your-subdomain>.workers.dev/?image=<encoded-cdn-url>`
