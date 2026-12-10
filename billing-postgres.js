const { applyBillingEvent } = require('./billing');

function postgresBillingStore(client) {
  return {
    async findShops({ customerId, subscriptionId }) {
      const { rows } = await client.query(
        `SELECT id FROM pos_state
         WHERE ($1::text <> '' AND payload->'billing'->>'customerId' = $1)
            OR ($2::text <> '' AND payload->'billing'->>'subscriptionId' = $2)
         ORDER BY id
         FOR UPDATE`,
        [customerId || '', subscriptionId || '']
      );
      return rows.map(row => row.id);
    },
    async load(id) {
      const { rows } = await client.query('SELECT payload FROM pos_state WHERE id = $1 FOR UPDATE', [id]);
      return rows[0] ? structuredClone(rows[0].payload) : null;
    },
    async save(id, shop) {
      await client.query('UPDATE pos_state SET payload = $2 WHERE id = $1', [id, shop]);
    },
  };
}

async function applyPostgresBillingEvent(pool, event) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const result = await applyBillingEvent(event, postgresBillingStore(client));
    await client.query('COMMIT');
    return result;
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

module.exports = { applyPostgresBillingEvent };
