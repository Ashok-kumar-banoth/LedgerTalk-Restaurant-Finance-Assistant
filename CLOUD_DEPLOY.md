# LedgerTalk: Deploy the Telegram bot

For Windows PowerShell, Node 22 and the original Ready-to-Run package. The bundled data/finance.json contains a sanitized projection of the supplied dummy workbook. It remains ignored by Git. Use a free Cloudflare account and do not enter payment details to activate a paid plan.

## 1. Prepare the project

Extract the cloud upgrade into the existing LedgerTalk project, not into a new empty folder. From that folder, run:

```powershell
npm test
```

All 36 tests should pass. Check that data/finance.json exists. If it does not, regenerate from the original .xlsx according to README. Keep your original polling process running until the Worker is configured.

## 2. Authorize and deploy

```powershell
npx --yes wrangler@4 login
npx --yes wrangler@4 deploy
```

Authorize Cloudflare in the browser using your own account. If asked, create a free workers.dev subdomain. Copy the HTTPS Worker URL printed by Wrangler. No token belongs in source code. The health endpoint returns 503 until both secrets are set.

## 3. Configure secrets

Run these in the same PowerShell session. At the secure prompt, paste the complete current token from BotFather, not the bot username. No one else should see the token.

```powershell
$token = Read-Host "Paste current bot token" -AsSecureString; $env:TELEGRAM_BOT_TOKEN = [System.Net.NetworkCredential]::new("",$token).Password.Trim()
$env:TELEGRAM_BOT_TOKEN -match '^\d+:[A-Za-z0-9_-]{30,}$'
$env:TELEGRAM_BOT_TOKEN | npx --yes wrangler@4 secret put TELEGRAM_BOT_TOKEN
$env:TELEGRAM_WEBHOOK_SECRET = [guid]::NewGuid().ToString("N") + [guid]::NewGuid().ToString("N")
$env:TELEGRAM_WEBHOOK_SECRET | npx --yes wrangler@4 secret put TELEGRAM_WEBHOOK_SECRET
```

The match should be True. Both secret uploads must succeed. Use the actual printed Worker URL in the next prompt:

```powershell
$worker = Read-Host "Paste Worker HTTPS URL"
$worker = $worker.TrimEnd("/")
Invoke-RestMethod "$worker/health"
```

The health response should be "LedgerTalk Telegram webhook · ready". This checks configuration only; it does not prove Telegram replies work yet.

## 4. Switch Telegram from polling to webhook

Stop the original polling process with Ctrl+C in its terminal. Webhooks and polling cannot run concurrently. In the same PowerShell session where you set secrets:

```powershell
node scripts/manage-webhook.mjs register "$worker"
node scripts/manage-webhook.mjs status
```

Open https://t.me/LedgerTalkAshokBot and send /start, then the three required questions and the two bonus questions in README. Try "What about Swiggy?" immediately after the October Zomato reconciliation and /evidence after a successful answer. Leave the polling process stopped. Ensure the bot responds and pending updates drain. Test again several minutes later.

If there is a problem, remove webhook using the same session and resume the local bot:

```powershell
node scripts/manage-webhook.mjs remove
npm run telegram
```

Do not register a webhook until the Worker and both secrets are ready. Keep the local fallback. Never commit the bot token, webhook secret, Wrangler build cache or finance.json. If a credential is exposed, revoke it and replace the corresponding secret. The public dummy-data demo is intentionally available to any Telegram private chat, not suitable for real customer financial data without tenant authentication.

## 5. Publish the code updates

Once local tests pass, extract the same cloud upgrade ZIP into the existing LedgerTalk-GitHub directory. It contains source and documentation only, not the workbook or generated JSON. From the GitHub clone, run:

```powershell
git status --short
git add .gitignore README.md CLOUD_DEPLOY.md src/engine.mjs src/channel.mjs src/webhook.mjs cloudflare/worker.mjs wrangler.toml scripts/manage-webhook.mjs tests/webhook.test.mjs
git diff --cached --stat
git commit -m "Add persistent Telegram webhook deployment and evidence"
git push origin main
```

Only after a successful live test with local polling stopped, change the deployment status in README to verified always-on Telegram hosting, then commit that documentation change. Keep the web demo as a second way to try the project. Record at least three real queries and replies; verify recording permission in a private browser window before sending your submission.
