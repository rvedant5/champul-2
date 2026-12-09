# Champul 2.0

Champul board game, rebuilt as one Cloudflare Worker plus static client assets.

- Live: `https://champul2.<subdomain>.workers.dev`
- Health: `/api/health` returns `{"ok":true,"name":"champul2"}`
- Static assets come from `public/` and the Vite build in `dist/`
- CI-only builds: every push to `main` is tested and deployed by GitHub Actions
