# LedgerTalk — Conversational Restaurant Finance Assistant

A read-only finance assistant for the Namma Oota Kitchens dummy workbook (September–November 2026). Ask questions in plain English; answers are calculated on demand from transaction rows, not prewritten reports.

**[Telegram bot](https://t.me/LedgerTalkAshokBot)** (live on Cloudflare Workers; verified December 28, 2026) · **[Try the live web demo](https://ledgertalk-restaurant-finance-ashok.darkcorn3.chatgpt.site/)** · **[Original 13-sheet workbook](https://docs.google.com/spreadsheets/d/17kQmGAKML2g-cF11Wo2IU6lMLb4tf30anKvZeFzTJ9I/edit)**

## Run it

Requires Node.js 20+ (tested with Node 24) and Python for workbook ingestion. The public repository contains code, not the dataset. Download the original workbook as .xlsx, then regenerate the data using the commands below. No npm dependencies or LLM/API credentials for web or CLI.

```bash
python -m pip install -r requirements.txt
python scripts/prepare_data.py /path/to/workbook.xlsx data/finance.json
npm test
npm start
# Open http://localhost:3000
npm run ask -- "How much did Zomato pay us in October?"
```

For interactive CLI and follow-up questions: `npm run ask`. For static hosting: `node scripts/build.mjs`, serve the resulting `dist/`.

### Telegram (customer channel)

1. Open Telegram, start a conversation with [@BotFather](https://t.me/BotFather), run `/newbot`, choose a name and unique username.
2. Set the token in your local environment (do not paste into a repository or send it to anyone). Keep this terminal running:

   **macOS/Linux**:
   ```bash
   read -s TELEGRAM_BOT_TOKEN
   export TELEGRAM_BOT_TOKEN
   npm run telegram
   ```
   **Windows PowerShell**:
   ```powershell
   $token = Read-Host "Bot token" -AsSecureString
   $env:TELEGRAM_BOT_TOKEN = [System.Net.NetworkCredential]::new("",$token).Password
   npm run telegram
   ```
3. Open the bot in Telegram. Send `/start` and the questions below. `/reset` clears your chat context.

The adapter uses Telegram's Bot API long polling, private chats only, separate per-chat memory and safe message splitting. Set optional `TELEGRAM_ALLOWED_CHAT_IDS` (comma-separated) to restrict access. The public browser demo runs the same transaction-based calculation approach. The Telegram bot was tested end-to-end with real Telegram messages for all three required questions, both bonus questions, and a scoped follow-up. Local polling requires the user’s private token and a running process. For always-on hosting, use the Cloudflare webhook deployment below.

### Always-on Telegram hosting (Cloudflare Workers)

See [CLOUD_DEPLOY.md](CLOUD_DEPLOY.md) for a secure free-tier deployment, webhook registration, live verification and rollback. The Worker accepts authenticated Telegram updates, routes each private chat to a separate SQLite-backed Durable Object and persists the latest successful context and source rows. It handles retries and deduplicates recently processed updates; delivery is best-effort, not a formal exactly-once guarantee. No Telegram token belongs in Git. Cloud deployment verified on December 28, 2026: all three required questions, both bonus questions, a contextual follow-up and exact source evidence passed with local polling stopped.

## Architecture

```mermaid
flowchart LR
  A[13-tab workbook] --> B[Python normalization]
  B --> C[JSON: integer paise + sheet row IDs]
  D[Telegram text / Web chat / CLI] --> E[Intent + period + outlet + channel]
  F[Per-chat context] <--> E
  E --> G[Read-only calculation functions]
  C --> G
  G --> H[Answer + calculation + source rows]
  H --> D
```

- `scripts/prepare_data.py`: read every worksheet, normalize dates/outlet identifiers/vendor IDs, preserve blank payout receipts and source row numbers. The raw worksheet is not in this repository; the public repository intentionally excludes even the generated data. The local demo projection is dummy data and excludes raw bank narrations, UTRs, account numbers, merchant IDs, payment references, outlet managers, vendor banking/contact identifiers. Original exact UTR matches are computed during ingestion and retained as opaque source-row linkage keys. The source workbook hash and coverage are stored in metadata.
- `src/engine.mjs`: deterministic, allowlisted finance intents; exact integer-paise calculations. Date and channel filters, group-by and UTR reconciliation.
- `src/channel.mjs` / `telegram.mjs`: chat context, Telegram response delivery and chunking. /evidence lists exact worksheet rows for the latest successful answer.
- `cloudflare/worker.mjs`, `src/webhook.mjs`: hosted webhook, secret authentication, per-chat persistent state, delivery retries and duplicate-update tracking.
- `public/`: browser chat with expandable exact source worksheet row numbers.
- `tests/finance.test.mjs`: transaction invariants, independent workbook totals, required/bonus answers, follow-up and mocked Telegram delivery.

This implementation is deliberately a small, constrained conversational reporting agent, not an LLM making up figures or arbitrary SQL. The rule-based intent parser supports the stated intents and common variations; unsupported metrics/dates are declined. No LLM calls or generative answer arithmetic. No cloud provider cost or secrets needed for the browser.

## Ask these questions

| Question | Verified result |
| --- | --- |
| How much did Zomato pay us in October, and does it match our sales? | ₹23,00,066.65 bank credits vs ₹28,83,611.00 POS net sales. Different timing and deductions; ₹1,20,126.12 expected-cohort gap. |
| Which vendors haven't we paid, and how much do we owe them? | ₹42,11,215.50 across 41 vendors / 68 invoices. |
| Which outlet did best last month? | Koramangala, ₹24,01,319.00 November net sales. |
| Compare Zomato payouts to sales for each outlet in October. Which gap is biggest? | Whitefield, ₹1,28,473.27 raw sales less bank credits (not automatically unpaid money). |
| Which vendors are overdue, and what happens to cash if we pay them all this week? | ₹18,60,082.70 overdue; hypothetical cash ₹1,73,04,949.25. |
| What about Swiggy? | Try immediately after Zomato October; retains month and payout intent. |
| What about Whitefield? | Try after payout question; retains aggregator and period, filters outlet. |
| Pending aggregator payouts | ₹11,18,173.11 not received; ₹15,710.00 short receipts. |
| Catering receivables | ₹14,20,172.60 outstanding. |
| Bank balance November / Petty cash October / Cash UPI variance September / Purchase invoices | Computed from relevant source transactions. |

## Why sales and payout numbers differ

October Zomato POS sales = ₹28,83,611.00. Bank credits by transaction date = ₹23,00,066.65. Weekly settlements span month boundaries. The October payout-date cohort contains ₹32,27,579.00 order net sales, independently matched to the same POS dates and outlets. Deduct ₹8,07,386.23 commission, GST on commission, penalty, ads and TDS to get ₹24,20,192.77 expected. Recorded and UTR-linked October receipts both equal ₹23,00,066.65. Actual cohort short receipts = ₹1,200.00; blank/unreceived = ₹1,18,926.12. The ₹5,83,544.35 raw sales-minus-bank difference combines timing, fees and missing receipts; do not call it debt.

During ingestion, bank reconciliation links exact UTR suffix/reference matches to opaque settlement-row keys. At query time it requires a unique linked bank row and checks the amount; no amount-only guesses. Blank receipt cells stay null rather than becoming inferred payments.

## How the numbers were verified

Run `npm test`: 36 passing automated tests. The engine never uses Summary or Vendor payables as the answer source; tests use them as independent cross-checks.

- 24 outlet-month, 15 channel-month and three month totals match Summary.
- All 50 vendor summary rows match invoice-based invoiced, paid, outstanding and overdue amounts.
- All 2,946 daily sales rows, 150 purchase invoices, and 208 payout deductions and POS cohorts validate.
- The webhook tests verify rejected unauthorized requests, independent per-chat routing, durable follow-ups after restart, message retry/deduplication and exact evidence.
- All 190 nonblank payout receipts uniquely match bank credits; all recorded bank running balances and closing match.
- Four open balance totals match Summary; all 5 example/bonus questions tested with exact paise values.
- Mixed invoice date formats (40), variant vendor bill names (49), paid invoice rows missing refs (10), blank settlement receipts (18) are surfaced; IDs are used for joins. Outlet master codes/aliases are normalized.

## Refresh the data

Download the original Google Sheet as **Excel (.xlsx)**, not CSV (CSV only exports one tab).

```bash
python -m pip install -r requirements.txt
python scripts/prepare_data.py /path/to/workbook.xlsx data/finance.json
npm test
```

## Assumptions and limits

- The source is a fixed dummy workbook, Sep 1–Nov 30, 2026; it is not a live bank feed. "Last month" resolves to November 2026 for this December assignment. Vendor/catering snapshots are as of Nov 30; due before Nov 30 is overdue. Earlier historical balance snapshots cannot be reliably reconstructed from invoice balances alone.
- "Best outlet" means highest net sales excluding GST, not profit. Central kitchen and canteen purchases are included in vendor totals but are not sales outlets.
- Cash scenario uses the workbook closing bank balance, not cash on hand, and assumes no intervening transactions. No payment is initiated.
- The input is text, not speech or calls. Telegram text was tested against the official API; the web demo is public. Local/web chat memory is ephemeral, and the hosted Worker keeps limited conversation state (context, evidence rows and recent update IDs) in a separate Durable Object per chat. No raw user-question archive or external AI service. For real customer data deploy behind authentication, keep data server-side, use verified tenant-scoped data and never publish sensitive financial files.
- The assistant handles supported intents and straightforward follow-ups rather than unrestricted semantic queries; it asks for supported questions when parsing fails. For larger deployment add validated structured LLM intent extraction, SQL storage, dated payment ledger and stronger authentication.
- AI coding assistance: ChatGPT assisted workbook inspection, normalization, architecture, implementation, test creation, debugging, documentation, and web deployment. The supplied dummy data and independent totals were used to validate output. Review and understand the workflow before submitting and recording.

## Submission

The public web demo above was deployed and three required queries were manually verified in the browser. Real Telegram replies were independently checked for all six demo questions on local polling. Record a live conversation with at least three questions before submitting. The public web demo remains available even if the local Telegram process stops. 

