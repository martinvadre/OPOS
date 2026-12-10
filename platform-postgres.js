const { accountPageSize, redeemCode } = require('./platform');
const { billingConfig } = require('./billing');

function platformPostgres(pool) {
  let storage;
  function ensureCodes() {
    storage ||= (async () => {
      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        await client.query("SELECT pg_advisory_xact_lock(hashtext('opos-platform-codes'))");
        await client.query(`CREATE TABLE IF NOT EXISTS pos_platform_codes (
          code text PRIMARY KEY, label text NOT NULL, percent integer NOT NULL CHECK (percent BETWEEN 1 AND 100),
          active boolean NOT NULL DEFAULT true, redemptions integer NOT NULL DEFAULT 0
        )`);
        await client.query('COMMIT');
      } catch (error) {
        await client.query('ROLLBACK');
        throw error;
      } finally { client.release(); }
    })().catch(error => { storage = undefined; throw error; });
    return storage;
  }

  return {
    async accounts(term, page) {
      const pattern = '%' + term.replace(/[\\%_]/g, '\\$&') + '%';
      const { rows } = await pool.query(
        `SELECT c.id, c.username, COALESCE(to_jsonb(c)->>'email', '') AS email,
                COALESCE(s.payload->>'shopName', '') AS name, COALESCE(s.payload->'platformSuspended' = 'true', false) AS suspended,
                CASE
                  WHEN COALESCE(s.payload->'billing'->>'status', 'none') = 'incomplete' THEN 'incomplete'
                  WHEN COALESCE(s.payload->'billing'->>'status', 'none') IN ('trialing', 'active') AND s.payload->'billing'->>'cancelAtPeriodEnd' = 'true' THEN 'ending'
                  WHEN s.payload->'billing'->>'status' = 'trialing' THEN 'trial'
                  WHEN s.payload->'billing'->>'status' = 'active' THEN 'active'
                  WHEN s.payload->'billing'->>'status' IN ('past_due', 'unpaid') THEN 'past_due'
                  WHEN s.payload->'billing'->>'status' = 'canceled' THEN 'expired'
                  ELSE 'none'
                END AS subscription,
                COALESCE(s.payload->'platformActivity', '{}') AS activity
         FROM pos_credentials c JOIN pos_state s ON s.id = c.id
         WHERE c.username ILIKE $1 OR to_jsonb(c)->>'email' ILIKE $1 OR s.payload->>'shopName' ILIKE $1 OR c.id::text = $2
         ORDER BY c.id DESC LIMIT $3 OFFSET $4`,
        [pattern, term, accountPageSize + 1, page * accountPageSize]
      );
      return { accounts: rows.slice(0, accountPageSize), hasNext: rows.length > accountPageSize, billingEnabled: billingConfig().enabled };
    },
    async suspend(id, suspended) {
      if (id > 2147483647) return false;
      const { rowCount } = await pool.query(
        "UPDATE pos_state SET payload = jsonb_set(payload, '{platformSuspended}', to_jsonb($2::boolean)) WHERE id = $1",
        [id, suspended]
      );
      return !!rowCount;
    },
    async codes() {
      await ensureCodes();
      return (await pool.query('SELECT code, label, percent, active, redemptions FROM pos_platform_codes ORDER BY code')).rows;
    },
    async createCode({ code, label, percent }) {
      await ensureCodes();
      const { rowCount } = await pool.query('INSERT INTO pos_platform_codes (code, label, percent) VALUES ($1, $2, $3) ON CONFLICT DO NOTHING', [code, label, percent]);
      return !!rowCount;
    },
    async setCodeActive(code, active) {
      await ensureCodes();
      return !!(await pool.query('UPDATE pos_platform_codes SET active = $2 WHERE code = $1', [code, active])).rowCount;
    },
    async redeem(accountId, code) {
      await ensureCodes();
      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        const { rows: codes } = await client.query('SELECT code, label, percent, active FROM pos_platform_codes WHERE code = $1 FOR UPDATE', [code]);
        const { rows: shops } = await client.query('SELECT payload FROM pos_state WHERE id = $1 FOR UPDATE', [accountId]);
        const shop = shops[0]?.payload;
        const result = !shop || shop.platformSuspended === true
          ? { status: 403, value: { error: 'Shop access is suspended' } }
          : redeemCode(shop, codes[0]);
        if (result.save) {
          await client.query('UPDATE pos_state SET payload = $2 WHERE id = $1', [accountId, shop]);
          await client.query('UPDATE pos_platform_codes SET redemptions = redemptions + 1 WHERE code = $1', [code]);
        }
        await client.query('COMMIT');
        return result;
      } catch (error) {
        await client.query('ROLLBACK');
        throw error;
      } finally { client.release(); }
    },
  };
}

module.exports = { platformPostgres };
