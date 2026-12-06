import { createHmac } from 'node:crypto';

export function readSheetConfig(env) {
  const url = URL.parse(env.YSVOX_SHEETS_WEBHOOK_URL?.trim() ?? '');
  const secret = env.YSVOX_SHEETS_SECRET?.trim();
  if (!url || url.origin !== 'https://script.google.com' || url.username || url.password ||
      url.search || url.hash || !/^\/macros\/s\/[a-zA-Z0-9_-]+\/exec$/.test(url.pathname) ||
      !secret || secret.length < 32) return null;
  return { url, secret };
}

export async function saveOrderToSheet(order, config, fetchGoogle) {
  const now = new Date();
  const row = [
    order.id, now.toISOString(), order.fullName, order.phone, order.telegram, order.instagram,
    order.carrier === 'nova' ? 'Нова пошта' : 'Укрпошта', order.city, order.delivery,
    order.recipientName, order.recipientPhone, order.exercises ? 'Так' : 'Ні',
  ];
  const payload = JSON.stringify({ issuedAt: now.getTime(), rows: [row] });
  const signature = createHmac('sha256', config.secret).update(payload).digest('hex');
  const signal = AbortSignal.timeout(12_000);
  let response = await fetchGoogle(config.url, {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ payload, signature }), redirect: 'manual', signal,
  });

  if (response.status === 302 || response.status === 303) {
    const redirect = URL.parse(response.headers.get('location') ?? '');
    if (redirect?.origin !== 'https://script.googleusercontent.com' || redirect.username || redirect.password) {
      throw new Error('Unexpected Google Apps Script redirect');
    }
    response = await fetchGoogle(redirect, { redirect: 'error', signal });
  }

  const receipt = response.ok ? await response.json() : null;
  if (receipt?.ok !== true || !Array.isArray(receipt.ids) ||
      receipt.ids.length !== 1 || receipt.ids[0] !== order.id) {
    throw new Error('Google Sheets did not acknowledge the order');
  }
}
