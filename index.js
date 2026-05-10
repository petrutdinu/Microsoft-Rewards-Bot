const { chromium } = require("playwright");
const path = require("path");
const fs = require("fs");
const config = require("./config");
const searchTerms = require("./searches");

const USER_DATA_DIR = path.resolve(config.USER_DATA_DIR);

const MOBILE_USER_AGENT =
  "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1";

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function pickRandomSearches(terms, count) {
  const shuffled = [...terms].sort(() => Math.random() - 0.5);
  return shuffled.slice(0, count);
}

async function doSearches(browser, count, label) {
  const page = await browser.newPage();
  await page.setExtraHTTPHeaders({ "Accept-Language": "en-US,en;q=0.9" });
  await page.goto("https://www.bing.com", { waitUntil: "domcontentloaded" });
  await sleep(config.PAGE_LOAD_DELAY_MS);

  const searches = pickRandomSearches(searchTerms, count);
  console.log(`\n--- ${label} (${count}) ---`);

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
}

async function doDailySet(browser) {
  console.log("\n--- Daily Set ---");
  const page = await browser.newPage();

  await page.goto("https://rewards.bing.com", { waitUntil: "domcontentloaded", timeout: 20_000 });
  await sleep(4000);

  const cards = await page.evaluate(() => {
    const els = Array.from(document.querySelectorAll("mee-rewards-daily-set-item-content"));
    return els
      .map((el) => {
        const link = el.querySelector("a.ds-card-sec");
        let title = "";
        try {
          const scope = angular.element(el).isolateScope();
          if (scope && scope.$ctrl && scope.$ctrl.item) title = scope.$ctrl.item.title || "";
        } catch (_) {}
        return {
          title,
          disabled: link ? link.getAttribute("aria-disabled") === "true" : true,
          href: link ? link.href : null,
        };
      })
      .filter((c) => !c.disabled && c.href && !c.href.endsWith("#"));
  });

  await page.close();

  if (cards.length === 0) {
    console.log("  No daily set cards found (page may not have loaded).");
    return;
  }

  console.log(`  Found ${cards.length} card(s).`);

  for (let i = 0; i < cards.length; i++) {
    const { title, href } = cards[i];
    console.log(`  [${i + 1}/${cards.length}] Opening: "${title}"`);
    const cardPage = await browser.newPage();
    try {
      await cardPage.goto(href, { waitUntil: "domcontentloaded", timeout: 15_000 });
      await sleep(2000);
    } catch (err) {
      console.error(`    Failed: ${err.message}`);
    } finally {
      await cardPage.close();
    }
  }

  console.log("  Daily set done.");
}

async function run() {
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
    await loginBrowser.waitForEvent("close", { timeout: 300_000 }).catch(() => {});
    await loginBrowser.close().catch(() => {});
    console.log("Session saved. Starting...\n");
  }

  // Desktop browser
  const desktop = await chromium.launchPersistentContext(USER_DATA_DIR, {
    headless: config.HEADLESS,
    args: ["--start-maximized"],
    userAgent:
      "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36",
    locale: "en-US",
    timezoneId: "America/New_York",
  });

  await doSearches(desktop, config.SEARCH_COUNT, "Desktop Searches");
  await doDailySet(desktop);
  await desktop.close();

  // Mobile browser — separate user data dir so sessions don't conflict
  const MOBILE_USER_DATA_DIR = path.resolve(config.USER_DATA_DIR + "-mobile");
  const needsMobileLogin = !fs.existsSync(MOBILE_USER_DATA_DIR);

  if (needsMobileLogin) {
    console.log("\n=== MOBILE: Login Required ===");
    console.log("A mobile browser window will open. Please log in, then close it.\n");

    const loginBrowser = await chromium.launchPersistentContext(MOBILE_USER_DATA_DIR, {
      headless: false,
      userAgent: MOBILE_USER_AGENT,
      viewport: { width: 390, height: 844 },
      deviceScaleFactor: 3,
      isMobile: true,
      hasTouch: true,
    });
    const page = await loginBrowser.newPage();
    await page.goto("https://www.bing.com");
    console.log("Waiting for mobile login...");
    await loginBrowser.waitForEvent("close", { timeout: 300_000 }).catch(() => {});
    await loginBrowser.close().catch(() => {});
    console.log("Mobile session saved.\n");
  }

  const mobile = await chromium.launchPersistentContext(MOBILE_USER_DATA_DIR, {
    headless: config.HEADLESS,
    userAgent: MOBILE_USER_AGENT,
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 3,
    isMobile: true,
    hasTouch: true,
    locale: "en-US",
    timezoneId: "America/New_York",
  });

  await doSearches(mobile, config.MOBILE_SEARCH_COUNT, "Mobile Searches");
  await mobile.close();

  console.log("\nAll done! Check your Microsoft Rewards dashboard to confirm points.");
}

run().catch((err) => {
  console.error("Fatal error:", err);
  process.exit(1);
});
