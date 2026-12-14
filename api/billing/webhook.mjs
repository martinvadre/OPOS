import billing from '../../billing.js';
import billingPostgres from '../../billing-postgres.js';
import pg from 'pg';

const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL, max: 1, idleTimeoutMillis: 10000 });

function json(status, value) {
  return new Response(JSON.stringify(value), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' },
  });
}

export async function POST(request) {
  try {
    const raw = await request.text();
    if (Buffer.byteLength(raw) > 1000000) return json(413, { error: 'Request too large' });
    const config = billing.billingConfig();
    if (!config.enabled) return json(503, { error: 'Billing is not configured' });
    const parsed = billing.parseSignedEvent(raw, request.headers.get('stripe-signature'), config.webhookSecret);
    if (!parsed.ok) return json(parsed.status, { error: parsed.error });
    if (!process.env.DATABASE_URL) return json(503, { error: 'Database not configured' });
    const result = await billingPostgres.applyPostgresBillingEvent(pool, parsed.event);
    return json(result.status, result.body);
  } catch {
    console.error('Stripe webhook failed');
    return json(500, { error: 'Server error' });
  }
}
