# Site Uptime & Error 1102 Watchdog

Lightweight external uptime watchdog running every **15 minutes** on GitHub Actions (public repo = **0 private Actions minutes used**) with instant **Telegram** alerts.

## What It Checks

- **IELTS Studio (`https://theieltsstudio.com`)** — 11 checks: Homepage, Pricing, Cue Cards, Mock Tests, Practice Tests, Free Listening Test, Australia PR Calculator, UK Visa Checker, `/api/pricing/region`, Listening Audio manifest, and Sitemap
- **PTE Studio (`https://theptestudio.com`)** — 11 checks: Homepage, Pricing, Practice Hub, Mock Tests, Diagnostic Test, Score Conversion, Guides, AI Tutor, PTE Australia, PTE Canada, and Sitemap
- **CELPIP Studio (`https://thecelpipstudio.com`)** — 11 checks: Homepage, Pricing (`/subscribe`), Mock Tests, Practice Tests, Listening, Reading, Writing, Speaking, AI CELPIP Teacher, CLB Calculator, and Sitemap
- Specifically detects **Cloudflare Error 1102** (`503 Worker exceeded resource limits`), `5xx` errors, broken Listening audio manifests, and rendered error boundaries
- Retries any failing URL once after 3 seconds before alerting to prevent false alarms

## Setup (2 Secrets)

Add these two **Repository secrets** under **Settings → Secrets and variables → Actions**:

1. `TELEGRAM_ALERT_BOT_TOKEN` — token from `@BotFather`
2. `TELEGRAM_ALERT_CHAT_ID` — your Telegram chat ID

## Send a 1-Click Test Alert

Open **Actions → External Uptime & Error 1102 Watchdog → Run workflow**, check **"Send a test Telegram alert even when all checks pass"**, and click **Run workflow**.
