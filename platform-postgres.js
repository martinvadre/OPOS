const { accountPageSize, redeemCode, platformShopDetails, shopPublicIdentifiers } = require('./platform');
const { billingConfig } = require('./billing');

function platformPostgres(pool, mutateShop) {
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

  let identifierStorage;
  function ensureIdentifiers() {
    identifierStorage ||= (async () => {
      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        await client.query("SELECT pg_advisory_xact_lock(hashtext('opos-short-public-ids'))");
        await client.query(`CREATE TABLE IF NOT EXISTS pos_public_identifiers (
          shop_id integer NOT NULL REFERENCES pos_state(id) ON DELETE CASCADE,
          branch_id text NOT NULL,
          public_id text NOT NULL UNIQUE,
          PRIMARY KEY (shop_id, branch_id)
        )`);
        await client.query(`
          UPDATE pos_public_identifiers
          SET public_id = upper(left(replace(gen_random_uuid()::text, '-', ''), 12))
          WHERE public_id ~ '^[SB]-[A-F0-9]{10}$'
        `);
        await client.query('COMMIT');
      } catch (error) {
        await client.query('ROLLBACK');
        throw error;
      } finally { client.release(); }
    })().catch(error => { identifierStorage = undefined; throw error; });
    return identifierStorage;
  }

  async function assignIdentifiers(db, id, branchIds) {
    for (let attempt = 0; attempt < 5; attempt++) {
      const { rows: [result] } = await db.query(`
        WITH missing AS (
          SELECT shop.id, scope.branch_id FROM pos_state shop
          CROSS JOIN unnest($2::text[]) AS scope(branch_id)
          LEFT JOIN pos_public_identifiers i ON i.shop_id = shop.id AND i.branch_id = scope.branch_id
          WHERE i.shop_id IS NULL AND ($1::integer IS NULL OR shop.id = $1)
        ), assigned AS (
          INSERT INTO pos_public_identifiers (shop_id, branch_id, public_id)
          SELECT id, branch_id, upper(left(replace(gen_random_uuid()::text, '-', ''), 12))
          FROM missing ORDER BY id, branch_id
          ON CONFLICT DO NOTHING RETURNING 1
        )
        SELECT (SELECT count(*) FROM missing) = (SELECT count(*) FROM assigned) AS complete
      `, [id, branchIds]);
      if (result.complete) return;
    }
    throw new Error('Unable to allocate public identifiers');
  }

  async function identifiers(id, branches) {
    await ensureIdentifiers();
    const scopes = ['', ...branches.map(branch => branch.id)];
    await assignIdentifiers(pool, id, scopes);
    const { rows } = await pool.query(
      'SELECT branch_id, public_id FROM pos_public_identifiers WHERE shop_id = $1 AND branch_id = ANY($2::text[])', [id, scopes]
    );
    return shopPublicIdentifiers(Object.fromEntries(rows.map(row => [row.branch_id, row.public_id])));
  }

  return {
    ensureIdentifiers,
    assignIdentifiers,
    identifiers,
    async accounts(term, page) {
      await ensureIdentifiers();
      await assignIdentifiers(pool, null, ['']);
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
                COALESCE(s.payload->'platformActivity', '{}') AS activity, i.public_id AS "storePublicId"
         FROM pos_credentials c JOIN pos_state s ON s.id = c.id JOIN pos_public_identifiers i ON i.shop_id = s.id AND i.branch_id = ''
         WHERE c.username ILIKE $1 OR to_jsonb(c)->>'email' ILIKE $1 OR s.payload->>'shopName' ILIKE $1 OR c.id::text = $2 OR i.public_id = upper($2)
         ORDER BY c.id DESC LIMIT $3 OFFSET $4`,
        [pattern, term, accountPageSize + 1, page * accountPageSize]
      );
      return { accounts: rows.slice(0, accountPageSize), hasNext: rows.length > accountPageSize, billingEnabled: billingConfig().enabled };
    },
    async shop(id) {
      const { rows } = await pool.query(
        `SELECT payload->>'shopName' AS "shopName", payload->>'mainBranchName' AS "mainBranchName",
                payload->'mainBranchDetails' AS "mainBranchDetails", payload->'platformGrants' AS "platformGrants",
                ARRAY(SELECT jsonb_build_object('id', branch->'id', 'name', branch->'name', 'code', COALESCE(branch->'code', 'null'),
                           'location', COALESCE(branch->'location', '""'), 'floor', COALESCE(branch->'floor', '""'),
                           'archived', COALESCE(branch->'archived', 'false'))
                      FROM jsonb_array_elements(COALESCE(payload->'branches', '[]'::jsonb)) AS branch) AS branches
         FROM pos_state s WHERE s.id = $1`, [id]
      );
      if (!rows.length) return;
      const details = platformShopDetails(rows[0]);
      return { ...details, ...await identifiers(id, details.branches) };
    },
    editShop(id, change) {
      return mutateShop(id, change, { platformOwner: true });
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
