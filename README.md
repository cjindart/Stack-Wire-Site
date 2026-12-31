# Stack Wire

A daily tech briefing that researches, checks and publishes itself:
https://cjindart.github.io/Stack-Wire-Site/

1. A Claude scheduled task runs each morning. It follows [EDITION.md](EDITION.md),
   pushes `content/<date>.json` to `main`, and sends a notification with the
   headlines. Manage it at https://claude.ai/code/routines.
2. That push starts `.github/workflows/deploy.yml`, which checks the edition,
   builds the site and deploys it to GitHub Pages. If the check fails, the last
   good edition stays online and GitHub emails the repo owner.
3. `.github/workflows/watchdog.yml` runs later in the morning and fails, which
   also sends an email, if there is no good edition for the day.

No API keys are involved. Research uses the Claude plan.

## Scheduled task settings

- **Repository:** `cjindart/Stack-Wire-Site`. Without it the run can't push.
- **Network access:** Full. Otherwise it can't open news articles.
- **Connectors:** none needed.

## Working on it locally

```bash
npm run check   # check the newest edition, or: npm run check -- 2026-12-30
npm run build   # build every edition into dist/
npm run dev     # build and serve
```
