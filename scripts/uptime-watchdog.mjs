/**
 * External Uptime & Cloudflare Error 1102 Watchdog for The IELTS Studio.
 * Runs completely outside Cloudflare (via GitHub Actions every 15 minutes) so it catches
 * full-page 503 Error 1102 crashes, 5xx outages, and broken Listening audio even when
 * the website itself cannot run code.
 */

const SITE_URL = process.env.WATCHDOG_SITE_URL || "https://theieltsstudio.com";
const BOT_TOKEN = (process.env.TELEGRAM_ALERT_BOT_TOKEN || "").trim();
const CHAT_ID = (process.env.TELEGRAM_ALERT_CHAT_ID || "").trim();
const SEND_TEST = process.env.WATCHDOG_SEND_TEST === "true";

const CHECKS = [
  { path: "/", kind: "html", label: "Homepage" },
  { path: "/pricing", kind: "html", label: "Pricing" },
  { path: "/cue-cards", kind: "html", label: "Cue Cards" },
  { path: "/ielts-mock-tests", kind: "html", label: "Mock Tests" },
  { path: "/ielts-practice-tests", kind: "html", label: "Practice Tests" },
  { path: "/ielts-practice-tests/ielts-listening-practice-test-1", kind: "html", label: "Free Listening Test" },
  { path: "/ielts-for-australia-pr", kind: "html", label: "Australia PR Calculator" },
  { path: "/ielts-for-uk-visa", kind: "html", label: "UK Visa Checker" },
  { path: "/api/pricing/region", kind: "json", label: "Pricing Region API" },
  { path: "/api/listening/ls-t33-s1/audio", kind: "audio-manifest", label: "Listening Audio Manifest" },
  { path: "/sitemap.xml", kind: "xml", label: "Sitemap" },
];

const UA = "IELTS-Studio-Watchdog/1.0 (+https://theieltsstudio.com)";

async function sendTelegram(text) {
  if (!BOT_TOKEN || !CHAT_ID) {
    console.log("[watchdog] TELEGRAM_ALERT_BOT_TOKEN / TELEGRAM_ALERT_CHAT_ID not configured; skipping Telegram send.");
    return false;
  }
  const res = await fetch(`https://api.telegram.org/bot${encodeURIComponent(BOT_TOKEN)}/sendMessage`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      chat_id: CHAT_ID,
      text,
      disable_web_page_preview: true,
    }),
    signal: AbortSignal.timeout(8_000),
  });
  if (!res.ok) {
    const errText = await res.text().catch(() => "");
    console.error(`[watchdog] Telegram send failed: HTTP ${res.status} ${errText.slice(0, 120)}`);
    return false;
  }
  return true;
}

async function probeOnce(check) {
  const url = `${SITE_URL}${check.path}`;
  try {
    const res = await fetch(url, {
      headers: {
        "user-agent": UA,
        accept: check.kind === "html" ? "text/html" : check.kind === "xml" ? "application/xml" : "application/json",
      },
      redirect: "follow",
      signal: AbortSignal.timeout(12_000),
    });
    const text = await res.text();
    const isCf1102 = res.status === 503 && /Error 1102|Worker exceeded resource limits/i.test(text);
    if (isCf1102) {
      return { ok: false, status: 503, reason: "Cloudflare Error 1102 (Worker exceeded resource limits)" };
    }
    if (res.status !== 200) {
      return { ok: false, status: res.status, reason: `HTTP ${res.status}` };
    }
    if (check.kind === "html") {
      if (text.includes('id="__next_error__"') || text.includes("Application error: a client-side exception")) {
        return { ok: false, status: res.status, reason: "Rendered Next/Vinext error boundary" };
      }
      if (!text.includes("<title>")) {
        return { ok: false, status: res.status, reason: "Missing <title> in HTML response" };
      }
    } else if (check.kind === "json") {
      const parsed = JSON.parse(text);
      if (!parsed || typeof parsed !== "object") {
        return { ok: false, status: res.status, reason: "Invalid JSON response" };
      }
    } else if (check.kind === "audio-manifest") {
      const parsed = JSON.parse(text);
      if (!parsed?.ok || !parsed?.available) {
        return { ok: false, status: res.status, reason: "Listening audio manifest unavailable" };
      }
    } else if (check.kind === "xml") {
      if (!text.includes("<urlset")) {
        return { ok: false, status: res.status, reason: "Invalid sitemap XML" };
      }
    }
    return { ok: true, status: res.status, reason: "OK" };
  } catch (error) {
    return {
      ok: false,
      status: 0,
      reason: error instanceof Error ? error.message.slice(0, 120) : "Network timeout/error",
    };
  }
}

async function probeWithRetry(check) {
  const first = await probeOnce(check);
  if (first.ok) return first;
  await new Promise((r) => setTimeout(r, 3_000));
  return probeOnce(check);
}

async function main() {
  const failures = [];
  for (const check of CHECKS) {
    const result = await probeWithRetry(check);
    console.log(`[watchdog] ${result.ok ? "PASS" : "FAIL"} ${result.status} ${check.path} — ${result.reason}`);
    if (!result.ok) {
      failures.push({ ...check, ...result });
    }
  }

  const stamp = new Date().toISOString().replace("T", " ").slice(0, 19);

  if (failures.length > 0) {
    const lines = [
      "🚨 IELTS Studio External Watchdog ALERT",
      `${failures.length} of ${CHECKS.length} checks failed on ${SITE_URL}:`,
      "",
      ...failures.map((f) => `• ${f.label} (${f.path}): ${f.reason}`),
      "",
      `Checked (UTC): ${stamp}`,
    ];
    await sendTelegram(lines.join("\n"));
    process.exit(1);
  }

  if (SEND_TEST) {
    const sent = await sendTelegram(
      `✅ IELTS Studio Watchdog test alert\nAll ${CHECKS.length}/${CHECKS.length} live checks passed on ${SITE_URL}.\nTime (UTC): ${stamp}`,
    );
    console.log("[watchdog] Test alert sent:", sent);
  }

  console.log(`[watchdog] All ${CHECKS.length}/${CHECKS.length} checks healthy.`);
}

await main();
