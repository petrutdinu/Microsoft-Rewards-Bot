# 🤖 Microsoft Rewards Bot

Tired of manually searching things on Bing every day just for rewards points? This does it for you.

---

## 🚀 Setup

Run these once after cloning:

```bash
npm install
npx playwright install chromium
```

## ▶️ Usage

```bash
npm start
```

First time running it, a browser will pop up - log in to your Microsoft account and close it. That's it, it remembers you from then on.

---

## ⚙️ Config

Tweak `config.js` if you want to change anything:

| Option | Default | |
|---|---|---|
| `SEARCH_COUNT` | `10` | how many searches to do |
| `DELAY_BETWEEN_SEARCHES_MS` | `6000` | wait between searches (ms) |
| `HEADLESS` | `false` | hide the browser |
| `USER_DATA_DIR` | `./user-data` | where your session is stored |

---

## 🔑 Login & Session

Your session is saved in `user-data/` on your machine - nothing gets uploaded anywhere.

Want to switch accounts? Just delete the `user-data/` folder and run again.
