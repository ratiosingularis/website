# Ratio Singularis Website

Static website and brand assets for [ratiosingularis.com](https://ratiosingularis.com).

## Layout

- `site/` — Cloudflare Pages deploy root (zero-build static HTML, CSS, vanilla JS, SVG brand assets, `_headers`, `robots.txt`, `sitemap.xml`)
- `site/data/` — Compact JSON stats and searchable proof index built from `solves/index.json`
- `scripts/build_data.py` — Data rebuild script
- `brand-assets/` — High-resolution PNG avatar and social banner

## Refresh archive data

```bash
python3 -I scripts/build_data.py
```

Upstream pull-request credit belongs to the PR author ([`@bigdegenenergy`](https://github.com/bigdegenenergy)) on [`lefttosolve2/open-math-agents`](https://github.com/lefttosolve2/open-math-agents).
