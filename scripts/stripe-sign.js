#!/usr/bin/env node
const crypto = require('node:crypto');
const fs = require('node:fs');

const secret = process.env.STRIPE_WEBHOOK_SECRET;
if (!secret) {
  console.error('Set STRIPE_WEBHOOK_SECRET to the whsec_ value from stripe listen or the Dashboard.');
  process.exit(1);
}
const payload = fs.readFileSync(0, 'utf8');
const timestamp = Math.floor(Date.now() / 1000);
const signature = crypto.createHmac('sha256', secret).update(`${timestamp}.${payload}`).digest('hex');
process.stdout.write(`t=${timestamp},v1=${signature}\n`);
