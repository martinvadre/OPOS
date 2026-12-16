# OPOS

OPOS is a point-of-sale app. The local server stores products and sales in `pos-data.json` and the salted password hash in `credentials.json`. These files stay on this Mac in local mode. The interface works in Safari on a Mac or iPad.

## Start on the Mac

Requires Node.js 22.13 or newer and npm. Double-click `start.command` to launch the local app. The first launch asks you to create a password of at least 12 characters. Keep the terminal window open while using OPOS.

Open `http://localhost:3000/manage` on the Mac for owner sign-in and settings. The root URL opens the paired-device POS. A device on the same Wi-Fi can use the Mac's IP address, such as `http://192.168.1.105:3000/pos` while that address remains assigned to this Mac. The Mac must stay awake and online. macOS may ask you to allow Node incoming connections.

Back up `pos-data.json`, `credentials.json`, and `promptpay-id.txt` together. To change the password, stop the server, run `./set-password.command`, then restart it; existing sales remain intact. The data file supports one running OPOS server process. The old, empty `pos.sqlite` is no longer used.

## iPad on another network

A local IP address only works on the same network. For access elsewhere, install Tailscale on the Mac and iPad, connect both to the same account, then run `tailscale serve --bg 3000` on the Mac. Open the HTTPS address from `tailscale serve status` in iPad Safari. The Tailscale command currently on this Mac points to a missing app, so reinstalling Tailscale is needed for this option.

## Using OPOS

Add or edit products in **Menu**. Tap products to fill the basket, then check out to record a sale. Cash checkout checks the amount received and calculates change. If enabled in Settings, PromptPay checkout generates a QR code for the current total; the QR code does not verify payment automatically. **Reports** shows sales by date and payment method. Product deletion hides it from the catalog and keeps past sales.

Owners sign in with email and password. To add a store, select **Create another store** in **Switch stores**. Reuse the same email and existing password to sign in to both stores together. Each store keeps its own inventory, sales, branches, and settings. Owners who have never added an email can use **Sign in to a legacy account**, then add an email in **Settings**. Changing email requires the current password. Email verification and email password recovery are not configured. Paired POS devices continue using QR pairing and PIN unlock.

Run `npm run build && npm test` to check the UI build and sale/stock behavior.

## Reserved store account

`SPECIAL_ACCOUNT_USERNAME` and `SPECIAL_ACCOUNT_EMAIL` identify an optional store whose sign-in email stays assigned and whose username cannot be registered or renamed to. Export both in the shell before starting the local server, and set the same names in the Vercel project environment for Production and Preview. OPOS does not load a `.env` file on its own. `.env.example` lists placeholder values such as `reserved-store` and `admin@example.com`.

When `SPECIAL_ACCOUNT_USERNAME` is unset, no username is reserved and no store is locked. When `SPECIAL_ACCOUNT_EMAIL` is unset or not a valid email address, OPOS does not assign or require a sign-in email. A missing or invalid value does not stop the server.

## Release versions

OPOS releases start at `1.0.0`. Increment the middle number for a larger feature update and reset the last number to zero, for example `1.1.0`. Increment the last number for a small patch, for example `1.1.1`. Tag releases with a `v` prefix.

## OPOS owner console

Open `/owner` to manage shop access, issue OPOS discount codes, and review shop activity. The console has its own sign-in. Set `OPOS_OWNER_KEY` to a random 64-character lowercase hex key in the production environment before enabling access. Generate one with `openssl rand -hex 32` and save it privately. Rotating the key expires existing console sessions. On the loopback preview, the owner access key is `1234`.

Shops redeem codes in **Settings → OPOS offers**. OPOS records the redeemed offer once per shop per code. Codes cover OPOS offers and are independent of checkout promotions. There is currently no OPOS subscription billing. Shop activity records a count and last recorded time for supported actions.
