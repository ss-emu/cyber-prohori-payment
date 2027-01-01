# Cyber Prohori — Node.js + Express payment backend starter

This package preserves the existing Cyber Prohori website and replaces the old personal-number/TrxID/email checkout with a server-backed order creation flow.

## Important current status

- SQLite database stores orders and item snapshots.
- Prices are recalculated from the server-owned catalogue; browser-submitted prices/names are ignored.
- bKash/Nagad payment initiation, callbacks and webhooks are **fail-closed and disabled**.
- No order can become `paid` in this starter. This is intentional: the owner currently has no merchant/gateway account or API credentials, so a live integration cannot safely or truthfully be activated yet.
- Do not accept real payments using the personal Send Money numbers as if they were gateway payments.

## Requirements

- Node.js 20+
- A hosting environment that supports a persistent writable disk for SQLite. For multi-instance/production hosting, migrate SQLite to PostgreSQL.

## Run locally

```bash
cp .env.example .env
npm install
npm run dev
```

Open http://localhost:3000. The website is served from `public/index.html`.

## API

- `GET /api/health` — health check
- `POST /api/orders` — validates email, provider and product IDs/quantities; calculates trusted total and persists a pending order.
- `POST /api/payments/:provider/initiate` — currently returns a safe disabled response until a real provider adapter is implemented.

Example order body:

```json
{
  "email": "buyer@example.com",
  "paymentMethod": "bkash",
  "items": [{"productId":"p2","quantity":1}]
}
```

## Before live payments

1. Apply for bKash online payment gateway/merchant checkout and Nagad merchant online payment access. Ask specifically for website/API checkout, not just a personal wallet or counter QR.
2. Obtain sandbox credentials and the exact current API integration pack for the approved products.
3. Add credentials only to server `.env` (or your hosting provider's secret manager). Never commit `.env` or put secrets in HTML/JS.
4. Implement the provider-specific token/signature flow, create-payment call, callback validation, execute/query verification, amount/currency/order matching, replay protection and idempotent state transition.
5. Test success, cancellation, duplicate callbacks, wrong amount, failed/timeout status and refund in sandbox.
6. Only after provider approval and successful testing, switch to live credentials and HTTPS.

The bKash integration must follow the exact merchant product/version provided during onboarding. Nagad API details should come from Nagad's merchant technical team; this starter does not guess undocumented endpoints or signing rules.

## Security notes

- `public/index.html` contains no gateway credentials.
- Helmet headers and API rate limiting are enabled. The site's existing inline JS/CSS means CSP is left disabled for this starter; configure a nonce/hash-based CSP before production.
- Add admin authentication, order management, transactional email, delivery/fulfilment, logging/monitoring, backups and privacy/retention controls before production launch.
- SQLite file must be backed up and must not be placed in the public directory.


## Policy pages (Bangla)

The following public pages are included and linked from the website footer:

- `/refund-policy.html` — cancellations, physical-product returns, digital-course refunds and refund requests.
- `/privacy-policy.html` — data collected, purposes, ShipMyForm contact/newsletter processing, payment-provider sharing and retention.
- `/terms-of-service.html` — website, course, product, service, payment, acceptable-use and legal terms.

These are operational policy drafts based on the current website and should be reviewed by a Bangladesh-qualified lawyer/business compliance professional before production publication. Confirm that the stated contact details, business identity, fulfilment practices and refund windows match actual operations.

## Deploy to Render (free web service)

This repository includes `render.yaml` for a free Render web service. Push the
repository to GitHub, then in Render choose **New + → Blueprint**, connect the
GitHub repository, and approve the `render.yaml` configuration. Render will
install dependencies, run `npm start`, and check `/api/health`.

**Important free-tier limitation:** Render free web services do not provide a
persistent disk. This starter uses SQLite at `./data/cyber-prohori.sqlite`,
so order data can be lost when the service restarts/redeploys or its filesystem
is replaced. Do not use this free deployment to store real customer orders.
For persistent production data, configure a managed PostgreSQL database and
migrate the SQLite code before accepting orders. Also, this starter intentionally
does not process bKash/Nagad payments; gateway initiation and callbacks remain
disabled until approved merchant credentials and verified provider adapters exist.
