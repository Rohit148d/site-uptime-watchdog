# Site Uptime & Error 1102 Watchdog

Lightweight external uptime watchdog running every **15 minutes** on GitHub Actions (public repo = **0 private Actions minutes used**) with instant **Telegram** alerts.

## What It Checks

- Core public pages on `https://theieltsstudio.com` (Homepage, Pricing, Cue Cards, Mock Tests, Practice Tests, Free Listening Test, Australia PR Calculator, UK Visa Checker)
- Public JSON/XML endpoints (`/api/pricing/region`, `/api/listening/ls-t33-s1/audio`, `/sitemap.xml`)
- Specifically detects **Cloudflare Error 1102** (`503 Worker exceeded resource limits`), `5xx` errors, broken Listening audio manifests, and rendered error boundaries
- Retries any failing URL once after 3 seconds before alerting to prevent false alarms

## Setup (2 Secrets)

Add these two **Repository secrets** under **Settings → Secrets and variables → Actions**:

1. `TELEGRAM_ALERT_BOT_TOKEN` — token from `@BotFather`
2. `TELEGRAM_ALERT_CHAT_ID` — your Telegram chat ID

## Send a 1-Click Test Alert

Open **Actions → External Uptime & Error 1102 Watchdog → Run workflow**, check **"Send a test Telegram alert even when all checks pass"**, and click **Run workflow**.
