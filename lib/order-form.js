const invalid = 'Перевір, чи заповнені всі поля, і спробуй ще раз.';
const uuid = /^[a-f\d]{8}(?:-[a-f\d]{4}){3}-[a-f\d]{12}$/i;

function readText(value, min, max) {
  if (typeof value !== 'string') return null;
  const text = value.trim();
  return text.length >= min && text.length <= max ? text : null;
}

function readPhone(value) {
  const phone = readText(value, 1, 30);
  if (!phone || !/^\+?[\d ()-]+$/.test(phone)) return null;
  const normalized = phone.replace(/[ ()-]/g, '');
  return /^\+?\d{10,15}$/.test(normalized) ? normalized : null;
}

export function validateOrder(input) {
  if (!input || typeof input.id !== 'string' || !uuid.test(input.id)) return { error: invalid };

  const fullName = readText(input.fullName, 2, 100);
  const phone = readPhone(input.phone);
  const telegram = readText(input.telegram, 1, 33);
  const instagram = readText(input.instagram, 1, 31);
  const city = readText(input.city, 2, 100);
  const delivery = readText(input.delivery, 1, 160);
  const { id, carrier, gift, exercises } = input;

  if (!fullName) return { error: 'Вкажи ПІБ.' };
  if (!phone) return { error: 'Перевір номер телефону.' };
  if (!telegram || !/^@?[a-zA-Z0-9_]{1,32}$/.test(telegram)) return { error: 'Вкажи нік у Telegram.' };
  if (!instagram || !/^@?[a-zA-Z0-9._]{1,30}$/.test(instagram)) return { error: 'Вкажи нік в Instagram.' };
  if (carrier !== 'nova' && carrier !== 'ukr') return { error: 'Обери службу доставки.' };
  if (!city) return { error: 'Вкажи населений пункт.' };
  if (!delivery) return { error: 'Заповни дані доставки.' };
  if (carrier === 'ukr' && !/^\d{5}$/.test(delivery)) {
    return { error: 'Вкажи п’ятизначний індекс відділення Укрпошти.' };
  }
  if (carrier === 'nova' && !/\d/.test(delivery)) {
    return { error: 'Вкажи номер відділення або поштомата Нової пошти.' };
  }
  if (gift !== undefined && gift !== 'yes') return { error: invalid };
  if (exercises !== undefined && exercises !== 'yes') return { error: invalid };

  const recipientName = readText(input.recipientName, 2, 100);
  const recipientPhone = readPhone(input.recipientPhone);
  if (gift && (!recipientName || !recipientPhone)) {
    return { error: 'Вкажи ПІБ і номер телефону отримувача подарунка.' };
  }

  return { order: {
    id, fullName, phone, telegram: `@${telegram.replace(/^@/, '')}`,
    instagram: `@${instagram.replace(/^@/, '')}`, carrier, city, delivery,
    recipientName: gift ? recipientName : '', recipientPhone: gift ? recipientPhone : '',
    exercises: exercises === 'yes',
  } };
}
