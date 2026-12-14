# Project rules

## Zero-cost operation

- Shops pay for OPOS with a subscription through Stripe. Stripe's payment processing fee and Stripe Billing percentage are accepted. Disclose those fees before a shop subscribes.
- The POS software and its infrastructure must still cost Martin nothing to develop, deploy, or operate. This applies to hosting, databases, APIs, authentication, storage, bandwidth, scheduled jobs, and any other service. Do not start a paid plan for a third-party service or for infrastructure without Martin's approval.
- Use free software, local tools, and free service plans within their free allowances. Do not rely on a time-limited trial or promotional credits for ongoing operation.
- Before adding a service or changing infrastructure, verify its current pricing, free limits, and overage behavior. Do not assume an existing account or integration is free.
- Do not start a paid subscription, upgrade a plan, enable paid features, or allow automatic paid overages for hosting or other infrastructure. Prefer hard spending limits or configurations that stop at the free allowance. The shop subscription in Stripe is the exception Martin approved.
- If a requested feature or expected usage could incur a charge, explain the cost and its trigger to the user before taking the step that creates that cost. Provide a practical zero-cost alternative and use it by default when it meets the request.
- If the request cannot be completed for free, explain the limitation and offer the closest free solution. Do not incur a charge without the user's explicit approval of that specific exception.
- For free tiers with usage limits, disclose relevant limits and what happens when they are reached. Do not promise unlimited free operation.

## Versioning

- Use `1.FEATURE.APPEARANCE` for the app version.
- Bump the version only when deploying. Local edits and previews do not change the version.
- At deployment, increment the middle number and reset the last number to zero if the changes since the previous deployment include a feature update.
- For an appearance-only deployment, increment the last number once, covering all local appearance changes since the previous deployment.
- Keep the app version in `package.json` and the root package entry in `package-lock.json` in sync.

## UI spacing

- Use OPOS blue (#0047AB) for accent fills and the darker blue token for readable text and icons on light surfaces.

- Report navigation cards use a 6pt icon-to-title gap and 12pt padding (16 CSS px) on all four sides. Size their height from the content and padding rather than adding excess minimum height.
- Use the shared 3pt spacing scale: 6pt for labels and adjacent controls, 9pt for related rows or icon/title gaps, and 12pt for card content and section gaps.
- Card headers must only allocate rows for content that exists; do not leave an empty description row after removing descriptions.
- Desktop uses a white sidebar with OPOS accent icons and an OPOS logo, without a top navigation bar. Its header has a square toggle button and an OPOS title that is visible only when expanded. Mobile retains its top bar with the same white and OPOS accent navigation colors.
- In the mobile top bar, align the toggle icon's left edge with the page heading: 6pt left padding, a 30pt button containing an 18pt icon, and a 6pt gap before OPOS.

- Report navigation rows match Settings’ Sign out row: 12pt titles, 18pt icons, and a 27pt content-row height.

## Form dropdowns

Use the shared `Select` component for native form dropdowns. It centers the chevron vertically, keeps it 12 CSS px from the inline end, and reserves room so field text cannot overlap it.

## Local test preview

Every requested change must end with a running local preview serving the latest build. Verify the preview responds successfully before replying.

After each OPOS change, provide the verified local preview link and the test login: `admin` / `1234`. Start the preview with `npm run preview:local` when it is not running. The preview listens at `http://127.0.0.1:3000` and uses the ignored `.opos-preview/` data folder. Rebuild after changes so the running server serves the latest files. These credentials are for the loopback test preview only.
