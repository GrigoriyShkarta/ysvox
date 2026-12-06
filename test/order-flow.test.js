import assert from 'node:assert/strict';
import { createHmac, randomUUID } from 'node:crypto';
import { test } from 'node:test';
import { createOrderHandler } from '../api/orders.js';

const origin = 'https://ysvox-example.vercel.app';
const env = {
  YSVOX_SHEETS_WEBHOOK_URL: 'https://script.google.com/macros/s/test-deployment/exec',
  YSVOX_SHEETS_SECRET: 'fake-secret-for-the-local-order-flow-test-only',
};
const submitted = {
  id: randomUUID(), fullName: 'Тест YSVOX', phone: '+380 (00) 000-00-00',
  telegram: '@ysvox_test', instagram: 'ysvox.test', carrier: 'ukr', city: 'Київ',
  delivery: '01001', gift: 'yes', exercises: 'yes', recipientName: 'Тест Отримувач',
  recipientPhone: '+380000000000',
};

function orderRequest(value, headers = {}) {
  return new Request(`${origin}/api/orders`, {
    method: 'POST', headers: { 'Content-Type': 'application/json', Origin: origin, ...headers },
    body: JSON.stringify(value),
  });
}

test('sends a signed order with all fields, follows only the Google receipt and preserves the id on retry', async () => {
  const rows = new Map();
  const fetchGoogle = async (url, options) => {
    if (url.origin === 'https://script.googleusercontent.com') {
      assert.equal(options.body, undefined);
      return Response.json({ ok: true, ids: [submitted.id] });
    }
    assert.equal(url.href, env.YSVOX_SHEETS_WEBHOOK_URL);
    const { payload, signature } = JSON.parse(options.body);
    assert.equal(signature, createHmac('sha256', env.YSVOX_SHEETS_SECRET).update(payload).digest('hex'));
    const { issuedAt, rows: [row] } = JSON.parse(payload);
    assert.equal(row[0], submitted.id);
    assert.equal(new Date(row[1]).getTime(), issuedAt);
    assert.deepEqual(row.slice(2), [
      'Тест YSVOX', '+380000000000', '@ysvox_test', '@ysvox.test', 'Укрпошта', 'Київ', '01001',
      'Тест Отримувач', '+380000000000', 'Так',
    ]);
    rows.set(row[0], row);
    return new Response(null, {
      status: 302, headers: { Location: 'https://script.googleusercontent.com/macros/echo' },
    });
  };
  const handler = createOrderHandler(env, fetchGoogle);
  for (let attempt = 0; attempt < 2; attempt++) {
    const response = await handler(orderRequest(submitted));
    assert.equal(response.status, 201);
    assert.deepEqual(await response.json(), { ok: true });
  }
  assert.equal(rows.size, 1);
});

test('rejects invalid delivery and incomplete gift data before sending anything to Google', async () => {
  const handler = createOrderHandler(env, () => assert.fail('Unexpected Google call'));
  assert.equal((await handler(orderRequest({ ...submitted, delivery: '1001' }))).status, 400);
  assert.equal((await handler(orderRequest({ ...submitted, recipientPhone: '' }))).status, 400);
  assert.equal((await handler(orderRequest({ ...submitted, exercises: 'no' }))).status, 400);
});

test('rejects oversized bodies and cross-site submissions before sending anything to Google', async () => {
  const handler = createOrderHandler(env, () => assert.fail('Unexpected Google call'));
  assert.equal((await handler(orderRequest({ ...submitted, city: 'а'.repeat(5000) }))).status, 413);
  assert.equal((await handler(orderRequest(submitted, { Origin: 'https://different.example' }))).status, 403);
});

test('never confirms an order with a mismatched receipt or a missing Google configuration', async () => {
  const incorrect = createOrderHandler(env, async () => Response.json({ ok: true, ids: [randomUUID()] }));
  assert.equal((await incorrect(orderRequest(submitted))).status, 503);
  const unconfigured = createOrderHandler({}, () => assert.fail('Unexpected Google call'));
  assert.equal((await unconfigured(orderRequest(submitted))).status, 503);
});
