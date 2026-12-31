/**
 * External Uptime & Cloudflare Error 1102 Watchdog for IELTS Studio, PTE Studio & CELPIP Studio.
 * Runs completely outside Cloudflare (via GitHub Actions every 15 minutes) so it catches
 * full-page 503 Error 1102 crashes, 5xx outages, and broken Listening audio even when
 * a website itself cannot run code.
 */

const BOT_TOKEN = (process.env.TELEGRAM_ALERT_BOT_TOKEN || "").trim();
const CHAT_ID = (process.env.TELEGRAM_ALERT_CHAT_ID || "").trim();
const SEND_TEST = process.env.WATCHDOG_SEND_TEST === "true";

const SITES = [
  {
    name: "IELTS Studio",
    url: process.env.WATCHDOG_IELTS_URL || "https://theieltsstudio.com",
    checks: [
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
    ],
  },
  {
    name: "PTE Studio",
    url: process.env.WATCHDOG_PTE_URL || "https://theptestudio.com",
    checks: [
      { path: "/", kind: "html", label: "Homepage" },
      { path: "/pricing", kind: "html", label: "Pricing" },
      { path: "/practice", kind: "html", label: "Practice Hub" },
      { path: "/mock", kind: "html", label: "Mock Tests" },
      { path: "/diagnostic", kind: "html", label: "Diagnostic Test" },
      { path: "/scores", kind: "html", label: "Score Conversion" },
      { path: "/guides", kind: "html", label: "Guides" },
      { path: "/tutor", kind: "html", label: "AI Tutor" },
      { path: "/pte-australia", kind: "html", label: "PTE Australia" },
      { path: "/pte-canada", kind: "html", label: "PTE Canada" },
      { path: "/sitemap.xml", kind: "xml", label: "Sitemap" },
    ],
  },
  {
    name: "CELPIP Studio",
    url: process.env.WATCHDOG_CELPIP_URL || "https://thecelpipstudio.com",
    checks: [
      { path: "/", kind: "html", label: "Homepage" },
      { path: "/subscribe", kind: "html", label: "Pricing / Subscribe" },
      { path: "/celpip-mock-test", kind: "html", label: "Mock Tests" },
      { path: "/celpip-practice-test", kind: "html", label: "Practice Tests" },
      { path: "/celpip-listening-practice", kind: "html", label: "Listening Practice" },
      { path: "/celpip-reading-practice", kind: "html", label: "Reading Practice" },
      { path: "/celpip-writing-practice", kind: "html", label: "Writing Practice" },
      { path: "/celpip-speaking-practice", kind: "html", label: "Speaking Practice" },
      { path: "/ai-celpip-teacher", kind: "html", label: "AI CELPIP Teacher" },
      { path: "/celpip-clb-calculator", kind: "html", label: "CLB Calculator" },
      { path: "/sitemap.xml", kind: "xml", label: "Sitemap" },
    ],
  },
];

const UA = "Site-Uptime-Watchdog/1.0 (+https://theieltsstudio.com)";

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

async function probeOnce(siteUrl, check) {
  const url = `${siteUrl}${check.path}`;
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

async function probeWithRetry(siteUrl, check) {
  const first = await probeOnce(siteUrl, check);
  if (first.ok) return first;
  await new Promise((r) => setTimeout(r, 3_000));
  return probeOnce(siteUrl, check);
}

async function main() {
  const siteReports = [];
  let totalFailures = 0;

  for (const site of SITES) {
    const failures = [];
    for (const check of site.checks) {
      const result = await probeWithRetry(site.url, check);
      console.log(
        `[watchdog] [${site.name}] ${result.ok ? "PASS" : "FAIL"} ${result.status} ${check.path} — ${result.reason}`,
      );
      if (!result.ok) {
        failures.push({ ...check, ...result });
      }
    }
    totalFailures += failures.length;
    siteReports.push({ site, failures });
  }

  const stamp = new Date().toISOString().replace("T", " ").slice(0, 19);

  if (totalFailures > 0) {
    const failedSites = siteReports.filter((r) => r.failures.length > 0);
    const titleNames = failedSites.map((r) => r.site.name).join(" & ");
    const lines = [`🚨 External Watchdog ALERT — ${titleNames}`];

    for (const { site, failures } of failedSites) {
      lines.push("", `${site.name} (${site.url}) — ${failures.length}/${site.checks.length} failed:`);
      for (const f of failures) {
        lines.push(`• ${f.label} (${f.path}): ${f.reason}`);
      }
    }
    lines.push("", `Checked (UTC): ${stamp}`);
    await sendTelegram(lines.join("\n"));
    process.exit(1);
  }

  const summaryLines = siteReports.map(
    ({ site }) => `• ${site.name} (${site.url}): ${site.checks.length}/${site.checks.length} passed`,
  );

  if (SEND_TEST) {
    const sent = await sendTelegram(
      ["✅ Site Watchdog test alert — All checks healthy!", "", ...summaryLines, "", `Time (UTC): ${stamp}`].join(
        "\n",
      ),
    );
    console.log("[watchdog] Test alert sent:", sent);
  }

  console.log(`[watchdog] All sites healthy (${SITES.reduce((n, s) => n + s.checks.length, 0)} checks passed).`);
}

await main();
