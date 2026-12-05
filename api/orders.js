import { validateOrder } from '../lib/order-form.js';
import { readSheetConfig, saveOrderToSheet } from '../lib/order-sheet.js';

const maxBodyBytes = 8_192;
const invalid = 'Перевір, чи заповнені всі поля, і спробуй ще раз.';
const unavailable = 'Зараз не вдалося підтвердити збереження замовлення. Спробуй ще раз.';

function respond(status, body, headers = {}) {
  return Response.json(body, { status, headers: { 'Cache-Control': 'no-store', ...headers } });
}

async function readBody(request) {
  if (Number(request.headers.get('content-length')) > maxBodyBytes) return { tooLarge: true };
  const reader = request.body?.getReader();
  if (!reader) return { data: null };

  const decoder = new TextDecoder();
  let bytes = 0;
  let text = '';
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      bytes += value.byteLength;
      if (bytes > maxBodyBytes) {
        await reader.cancel().catch(() => {});
        return { tooLarge: true };
      }
      text += decoder.decode(value, { stream: true });
    }
    return { data: JSON.parse(text + decoder.decode()) };
  } catch {
    return { data: null };
  } finally {
    reader.releaseLock();
  }
}

export function createOrderHandler(env = process.env, fetchGoogle = fetch) {
  return async function handleOrder(request) {
    if (request.method !== 'POST') {
      return respond(405, { ok: false, message: 'Відкрий форму замовлення на сайті YSVOX.' }, { Allow: 'POST' });
    }
    const origin = request.headers.get('origin');
    if (request.headers.get('sec-fetch-site') === 'cross-site' || (origin && origin !== new URL(request.url).origin)) {
      return respond(403, { ok: false, message: 'Відкрий форму замовлення на сайті YSVOX.' });
    }
    if (request.headers.get('content-type')?.split(';')[0].trim().toLowerCase() !== 'application/json') {
      return respond(415, { ok: false, message: invalid });
    }

    const { data, tooLarge } = await readBody(request);
    if (tooLarge) return respond(413, { ok: false, message: invalid });
    const { order, error } = validateOrder(data);
    if (error) return respond(400, { ok: false, message: error });

    const config = readSheetConfig(env);
    if (!config) return respond(503, { ok: false, message: unavailable });

    try {
      await saveOrderToSheet(order, config, fetchGoogle);
    } catch {
      console.warn('YSVOX: Google Sheets did not confirm the write');
      return respond(503, { ok: false, message: unavailable });
    }
    return respond(201, { ok: true });
  };
}

export default { fetch: createOrderHandler() };
