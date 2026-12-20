# OPOS

OPOS is a point-of-sale app. The local server stores products and sales in `pos-data.json` and the salted password hash in `credentials.json`. These files stay on this Mac in local mode. The interface works in Safari on a Mac or iPad.

## Start on the Mac

Requires Node.js 22.13 or newer and npm. Double-click `start.command` to launch the local app. The first launch asks you to create a password of at least 12 characters. Keep the terminal window open while using OPOS.

Open `http://localhost:3000/manage` on the Mac for owner sign-in and settings. The root URL opens the OPOS landing page. Use `/pos` to open the paired-device register directly. A device on the same Wi-Fi can use the Mac's IP address, such as `http://192.168.1.105:3000/pos` while that address remains assigned to this Mac. The Mac must stay awake and online. macOS may ask you to allow Node incoming connections.

Back up `pos-data.json`, `credentials.json`, and `promptpay-id.txt` together. To change the password, stop the server, run `./set-password.command`, then restart it; existing sales remain intact. The data file supports one running OPOS server process. The old, empty `pos.sqlite` is no longer used.

## iPad on another network

A local IP address only works on the same network. For access elsewhere, install Tailscale on the Mac and iPad, connect both to the same account, then run `tailscale serve --bg 3000` on the Mac. Open the HTTPS address from `tailscale serve status` in iPad Safari. The Tailscale command currently on this Mac points to a missing app, so reinstalling Tailscale is needed for this option.

## Using OPOS

Add or edit products in **Menu**. Tap products to fill the basket, then check out to record a sale. Cash checkout checks the amount received and calculates change. If enabled in Settings, PromptPay checkout generates a QR code for the current total; the QR code does not verify payment automatically. **Reports** shows sales by date and payment method. Product deletion hides it from the catalog and keeps past sales.

Owners sign in with email and password. To add a store, select **Create another store** in **Switch stores**. Reuse the same email and existing password to sign in to both stores together. Each store keeps its own inventory, sales, branches, and settings. Owners who have never added an email can use **Sign in to a legacy account**, then add an email in **Settings**. Changing email requires the current password. Paired POS devices continue using QR pairing and PIN unlock.

Signing up or changing an email sends a verification link. The link uses a single-use token that expires after 24 hours. OPOS stores only a hash of that token. The shop can keep signing in, pairing registers, and selling before the email is verified. **Settings** on `/manage` shows a notice and a button to resend the link. Resend is limited to one message a minute and five an hour. Email password recovery is not configured.

Without mail settings, development and the local preview print the verification link in the server console. Production does not print the link. To send real messages, set the SMTP variables below. OPOS does not use a paid email service. Leave `OPOS_REQUIRE_EMAIL_VERIFICATION` unset so existing shops are never blocked. Set it to `1` only if new sign-ups should verify before recording a sale or approving a register. Shops created earlier stay usable either way.

```
SMTP_HOST=
SMTP_PORT=587
SMTP_SECURE=false
SMTP_USER=
SMTP_PASS=
SMTP_FROM=noreply@example.com
OPOS_REQUIRE_EMAIL_VERIFICATION=
```

Run `npm run build && npm test` to check the UI build and sale/stock behavior.

## Reserved store account

`SPECIAL_ACCOUNT_USERNAME` and `SPECIAL_ACCOUNT_EMAIL` identify an optional store whose sign-in email stays assigned and whose username cannot be registered or renamed to. Export both in the shell before starting the local server, and set the same names in the Vercel project environment for Production and Preview. OPOS does not load a `.env` file on its own. `.env.example` lists placeholder values such as `reserved-store` and `admin@example.com`.

When `SPECIAL_ACCOUNT_USERNAME` is unset, no username is reserved and no store is locked. When `SPECIAL_ACCOUNT_EMAIL` is unset or not a valid email address, OPOS does not assign or require a sign-in email. A missing or invalid value does not stop the server.

## Release versions

OPOS releases start at `1.0.0`. Increment the middle number for a larger feature update and reset the last number to zero, for example `1.1.0`. Increment the last number for a small patch, for example `1.1.1`. Tag releases with a `v` prefix.

## OPOS owner console

Open `/owner` to manage shop access, issue OPOS discount codes, and review shop activity. The console has its own sign-in. Set `OPOS_OWNER_KEY` to a random 64-character lowercase hex key in the production environment before enabling access. Generate one with `openssl rand -hex 32` and save it privately. Rotating the key expires existing console sessions. On the loopback preview, the owner access key is `1234`.

Shops redeem codes in **Settings → OPOS offers**. OPOS records the redeemed offer once per shop per code. Codes cover OPOS offers and are independent of checkout promotions. Shop activity records a count and last recorded time for supported actions.

## Subscription billing

OPOS can charge each shop a recurring subscription through Stripe Checkout. Stripe is optional. When `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, or `STRIPE_PRICE_ID` is unset or not in the expected format, billing stays off and every shop keeps working as before. A value that is present but malformed is logged at startup. Each secret or price id needs at least 8 letters or digits after `sk_test_`, `sk_live_`, or `whsec_`, and at least 3 after `price_`. Dummy test values have to meet that length.

No shop is exempt. There is no free or legacy plan. A shop that has not subscribed sees the normal subscribe state. With enforcement left off, nothing is locked.

## Stripe prices to create

In Stripe test mode, create one product. Add two recurring Prices on that product. These are the decided prices. The amounts live in Stripe, and OPOS displays whatever those Prices return.

- Monthly: 299 THB every month, with a USD currency option of $7.99 on the same Price. Put that Price id in `STRIPE_PRICE_ID`.
- Yearly: 2,990 THB every year, with a USD currency option of $79 on the same Price. Put that Price id in `STRIPE_PRICE_ID_YEARLY`. Leave it unset to offer monthly only.

OPOS reads the amount, currency, and interval from Stripe, including each Price's `currency_options`, and does not store a price. Add the USD amount as a currency option on that same Price. Do not create a separate Price for USD. When a Price has both, the billing page lets the shop owner choose THB or USD, and Checkout opens in the chosen currency. OPOS offers only those two. Any other currency on the Price is hidden, and Checkout rejects it.

For now, put `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, `STRIPE_PRICE_ID`, and `STRIPE_PRICE_ID_YEARLY` on Vercel Preview only. Do not set them on Production yet.

`OPOS_BILLING_ENFORCE` must stay unset for now. Setting it to `1` would refuse new sales for `unpaid` and `canceled` subscriptions. That stays off.

`OPOS_BILLING_TRIAL_DAYS` stays unset, which means no trial. A positive number is sent to Checkout as `subscription_data.trial_period_days`. Trial wording is hidden when this is unset or `0`.

The signed webhook is `POST /api/billing/webhook`. To sign a local payload without the Stripe npm package, write the JSON to a file and run:

```
STRIPE_WEBHOOK_SECRET=whsec_... node scripts/stripe-sign.js < event.json
```

The script prints a `Stripe-Signature` header (`t=...,v1=...`) using HMAC-SHA256 over `timestamp.payload`. Send that header with the same raw JSON body.

`npm test` does not need a prior build. Run `npm run build` when you want to check the UI bundle.

Stripe pay-as-you-go Billing has no monthly fee. Stripe charges its payment processing fee plus 0.7% of subscription volume on each paid invoice. Card rates depend on the country and are listed at [stripe.com/pricing](https://stripe.com/pricing). Do not enable Stripe's monthly Billing contract or a custom portal domain. OPOS discount codes are not Stripe coupons. Shop owners can enter a Stripe promotion code on Checkout when one exists in the Stripe Dashboard.

Use Stripe test mode until real charges are intended. Live keys (`sk_live_...`) charge real cards. See `.env.example` for the variable names.

Local preview and `node server.js` load `.env.local` from the project root when that file exists. It is gitignored. Existing environment variables win over the file. Copy `.env.example` to `.env.local`, add the Stripe test values, then restart `npm run preview:local`. The local webhook URL is `http://127.0.0.1:3000/api/billing/webhook`.
