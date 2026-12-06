const SHEET_NAME = 'Замовлення YSVOX';
const HEADERS = [
  'Номер заявки', 'Дата й час (Київ)', 'ПІБ', 'Телефон', 'Telegram', 'Instagram',
  'Служба доставки', 'Населений пункт', 'Відділення, поштомат або індекс',
  'ПІБ отримувача подарунка', 'Телефон отримувача подарунка', 'Збірник вправ',
];

function onOpen() {
  SpreadsheetApp.getUi().createMenu('YSVOX')
    .addItem('Підготувати підключення', 'prepareYsvoxOrders')
    .addToUi();
}

function prepareYsvoxOrders() {
  const spreadsheet = SpreadsheetApp.getActiveSpreadsheet();
  const sheet = spreadsheet.getSheetByName(SHEET_NAME) || spreadsheet.insertSheet(SHEET_NAME);
  const header = sheet.getRange(1, 1, 1, HEADERS.length);
  if (sheet.getLastRow() === 0) {
    header.setValues([HEADERS]).setFontWeight('bold');
    sheet.setFrozenRows(1);
    sheet.setColumnWidths(1, HEADERS.length, 170);
  } else if (!headersMatch(sheet)) {
    throw new Error('Перший рядок аркуша «Замовлення YSVOX» вже містить інші дані.');
  }

  const properties = PropertiesService.getScriptProperties();
  const secret = properties.getProperty('YSVOX_SECRET') ||
    (Utilities.getUuid() + Utilities.getUuid()).replace(/-/g, '');
  properties.setProperties({ YSVOX_SPREADSHEET: spreadsheet.getId(), YSVOX_SECRET: secret });
  SpreadsheetApp.getUi().alert(
    'Аркуш готовий',
    'Ключ YSVOX_SECRET збережено у властивостях скрипта. Скопіюй його звідти в захищені змінні сайту.',
    SpreadsheetApp.getUi().ButtonSet.OK,
  );
}

function doPost(e) {
  const properties = PropertiesService.getScriptProperties();
  const secret = properties.getProperty('YSVOX_SECRET');
  const spreadsheetId = properties.getProperty('YSVOX_SPREADSHEET');
  const raw = e && e.postData && e.postData.contents;
  if (!secret || !spreadsheetId || !raw || raw.length > 50000) return json({ ok: false });

  let batch;
  try {
    const { signature, payload } = JSON.parse(raw);
    if (typeof payload !== 'string' || typeof signature !== 'string' || signature.length !== 64) {
      return json({ ok: false });
    }
    const expected = Utilities.computeHmacSha256Signature(payload, secret, Utilities.Charset.UTF_8)
      .map((byte) => (byte & 255).toString(16).padStart(2, '0')).join('');
    let mismatch = 0;
    for (let i = 0; i < expected.length; i++) mismatch |= signature.charCodeAt(i) ^ expected.charCodeAt(i);
    if (mismatch) return json({ ok: false });

    batch = JSON.parse(payload);
    if (!Number.isSafeInteger(batch.issuedAt) || Math.abs(Date.now() - batch.issuedAt) > 300000 ||
        !Array.isArray(batch.rows) || !batch.rows.length || batch.rows.length > 12 ||
        !batch.rows.every((row) => Array.isArray(row) && row.length === HEADERS.length &&
          row.every((value) => typeof value === 'string' && value.length <= 200) &&
          /^[a-f\d]{8}(?:-[a-f\d]{4}){3}-[a-f\d]{12}$/i.test(row[0]) &&
          Number.isFinite(Date.parse(row[1])))) return json({ ok: false });
  } catch {
    return json({ ok: false });
  }

  const lock = LockService.getScriptLock();
  if (!lock.tryLock(5000)) return json({ ok: false });
  try {
    const sheet = SpreadsheetApp.openById(spreadsheetId).getSheetByName(SHEET_NAME);
    if (!sheet || !headersMatch(sheet)) return json({ ok: false });
    const last = sheet.getLastRow();
    const ids = last > 1 ? sheet.getRange(2, 1, last - 1, 1) : null;
    const unique = new Map(batch.rows.map((row) => [row[0], row]));
    const newRows = [...unique.values()].filter(([id]) =>
      !ids || !ids.createTextFinder(id).matchCase(true).matchEntireCell(true).findNext());
    if (newRows.length) {
      const lastNewRow = last + newRows.length;
      if (lastNewRow > sheet.getMaxRows()) {
        sheet.insertRowsAfter(sheet.getMaxRows(), lastNewRow - sheet.getMaxRows());
      }
      const textRows = newRows.map((row) => row.map((value, column) =>
        SpreadsheetApp.newRichTextValue().setText(column === 1
          ? Utilities.formatDate(new Date(value), 'Europe/Kyiv', 'yyyy-MM-dd HH:mm:ss')
          : value).build()));
      sheet.getRange(last + 1, 1, newRows.length, HEADERS.length).setRichTextValues(textRows);
      SpreadsheetApp.flush();
    }
    return json({ ok: true, ids: batch.rows.map((row) => row[0]) });
  } catch {
    return json({ ok: false });
  } finally {
    lock.releaseLock();
  }
}

function headersMatch(sheet) {
  return sheet.getRange(1, 1, 1, HEADERS.length).getDisplayValues()[0]
    .every((value, i) => value === HEADERS[i]);
}

function json(response) {
  return ContentService.createTextOutput(JSON.stringify(response))
    .setMimeType(ContentService.MimeType.JSON);
}
