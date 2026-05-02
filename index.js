const { chromium } = require("playwright");
const path = require("path");
const fs = require("fs");
const config = require("./config");
const searchTerms = require("./searches");

const USER_DATA_DIR = path.resolve(config.USER_DATA_DIR);

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function pickRandomSearches(terms, count) {
  const shuffled = [...terms].sort(() => Math.random() - 0.5);
  return shuffled.slice(0, count);
}

async function runSearches() {
  if (!fs.existsSync(USER_DATA_DIR)) {
    console.log("=== FIRST RUN: Login Required ===");
    console.log("A browser window will open. Please:");
    console.log("  1. Log in to your Microsoft account on Bing");
    console.log("  2. Close the browser when done");
    console.log("Your session will be saved for future runs.\n");

    const loginBrowser = await chromium.launchPersistentContext(USER_DATA_DIR, {
      headless: false,
      args: ["--start-maximized"],
    });
    const page = await loginBrowser.newPage();
    await page.goto("https://www.bing.com");
    console.log("Waiting for you to log in and close the browser...");
    await loginBrowser.waitForEvent("close", { timeout: 300_000 }).catch(() => { });
    await loginBrowser.close().catch(() => { });
    console.log("Session saved. Starting searches...\n");
  }

  const browser = await chromium.launchPersistentContext(USER_DATA_DIR, {
    headless: config.HEADLESS,
    args: ["--start-maximized"],
    userAgent:
      "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36",
    locale: "en-US",
    timezoneId: "America/New_York",
  });

  const page = await browser.newPage();
  await page.setExtraHTTPHeaders({ "Accept-Language": "en-US,en;q=0.9" });

  await page.goto("https://www.bing.com", { waitUntil: "domcontentloaded" });
  await sleep(config.PAGE_LOAD_DELAY_MS);

  const signInLink = await page.$("a[id='id_l']").catch(() => null);
  if (signInLink) {
    const text = await signInLink.textContent().catch(() => "");
    if (text.toLowerCase().includes("sign in")) {
      console.warn("WARNING: Not signed in — points won't be tracked.");
      console.warn("Delete ./user-data and re-run to trigger the login flow.\n");
    }
  }

  const searches = pickRandomSearches(searchTerms, config.SEARCH_COUNT);
  console.log(`--- Daily Searches (${config.SEARCH_COUNT}) ---`);

  for (let i = 0; i < searches.length; i++) {
    const term = searches[i];
    console.log(`[${i + 1}/${searches.length}] "${term}"`);

    try {
      const url = `https://www.bing.com/search?q=${encodeURIComponent(term)}&form=QBLH&cc=US&setlang=en-US&mkt=en-US`;
      await page.goto(url, { waitUntil: "domcontentloaded", timeout: 15_000 });
      await sleep(1500 + Math.floor(Math.random() * 1500));
    } catch (err) {
      console.error(`    Failed: ${err.message}`);
    }

    if (i < searches.length - 1) await sleep(config.DELAY_BETWEEN_SEARCHES_MS);
  }

  await page.close();
  await browser.close();
  console.log("\nDone. Check your Microsoft Rewards dashboard to confirm points.");
}

runSearches().catch((err) => {
  console.error("Fatal error:", err);
  process.exit(1);
});
