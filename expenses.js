const fail = (status, error) => ({ status, value: { error } });

function expenseMutation(data, route, method, input) {
  const match = /^expenses\/(\d+)$/.exec(route);
  const expenses = data.expenses || [];
  const existing = match && expenses.find(expense => expense.id === Number(match[1]) && expense.active !== false);
  if (match && !existing) return fail(404, 'Expense not found');
  if (method === 'DELETE' && existing) {
    existing.active = false;
    return { status: 200, value: { ok: true }, save: true };
  }
  if (method === 'POST') {
    if (typeof input?.requestId !== 'string' || !/^[a-f0-9-]{36}$/.test(input.requestId)) return fail(400, 'Invalid expense request');
    const previous = expenses.find(expense => expense.requestId === input.requestId);
    if (previous) return { status: 200, value: { id: previous.id } };
  }
  const date = input?.date;
  const parsed = typeof date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(date) ? new Date(date) : null;
  const category = typeof input?.category === 'string' ? input.category.trim() : '';
  const description = typeof input?.description === 'string' ? input.description.trim() : '';
  if (!parsed || !Number.isFinite(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== date || !category || category.length > 60 || description.length > 200
    || !Number.isSafeInteger(input.amount) || input.amount <= 0 || input.amount > 100000000) {
    return fail(400, 'Enter a valid expense date, category, and amount');
  }
  const fields = { date, category, description, amount: input.amount };
  if (existing) {
    Object.assign(existing, fields);
    return { status: 200, value: { id: existing.id }, save: true };
  }
  const id = expenses.reduce((max, expense) => Math.max(max, expense.id), 0) + 1;
  data.expenses = [...expenses, { id, requestId: input.requestId, ...fields, active: true }];
  return { status: 201, value: { id }, save: true };
}

module.exports = { expenseMutation };
