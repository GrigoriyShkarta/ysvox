const levelPicker = document.querySelector('.level-picker');
const levelInputs = [...levelPicker.querySelectorAll('input')];
const levelCount = levelInputs.length;
const levelTitle = document.getElementById('level-title');
const levelDescription = document.getElementById('level-description');
const trainerLevel = document.getElementById('trainer-level');
const trainerPreview = document.getElementById('trainer-preview');
const poster = document.getElementById('trainer-poster');
const canvas = document.getElementById('trainer-frame');
const gesture = document.getElementById('trainer-gesture');
const context = canvas.getContext('2d');
const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

// The sheet stores one full turn, eight frames per engraved level.
const sheet = new Image();
const frameCount = 96;
const columns = 8;
const framesPerLevel = frameCount / levelCount;
const crop = { x: 137, y: 200, width: 206, height: 205 };
let framesReady = false;
let currentFrame = 0;
let paintedFrame = -1;
let animation;
let drag;

function wrap(index, count) {
  return ((index % count) + count) % count;
}

function renderRotation(frame) {
  currentFrame = frame;
  const index = wrap(Math.round(frame), frameCount);
  if (!framesReady || index === paintedFrame) return;

  const sourceX = (index % columns) * crop.width;
  const sourceY = Math.floor(index / columns) * crop.height;
  context.clearRect(0, 0, canvas.width, canvas.height);
  context.drawImage(poster, 0, 0);
  context.clearRect(crop.x, crop.y, crop.width, crop.height);
  context.drawImage(sheet, sourceX, sourceY, crop.width, crop.height,
    crop.x, crop.y, crop.width, crop.height);
  paintedFrame = index;
}

function turnToLevel(level, animate) {
  cancelAnimationFrame(animation);
  const levelFrame = (level - 1) * framesPerLevel;
  const start = currentFrame;
  const target = levelFrame + Math.round((start - levelFrame) / frameCount) * frameCount;
  const distance = Math.abs(target - start);

  if (!animate || !framesReady || reducedMotion.matches || distance < 1) {
    renderRotation(target);
    return;
  }

  const duration = Math.min(700, 155 + distance * 12);
  const startTime = performance.now();
  function step(now) {
    const progress = Math.min((now - startTime) / duration, 1);
    const eased = 1 - (1 - progress) ** 3;
    renderRotation(start + (target - start) * eased);
    if (progress < 1) animation = requestAnimationFrame(step);
  }
  animation = requestAnimationFrame(step);
}

function renderLevel(level, animate = true) {
  let title = `Рівень ${level} із ${levelCount}`;
  let description = `На видиху опір більший, ніж на рівні ${level - 1}, і менший, ніж на рівні ${level + 1}.`;

  if (level === 1) {
    title = 'Рівень 1 · найменший опір';
    description = 'На цьому рівні повітря проходить найлегше.';
  } else if (level === levelCount) {
    title = `Рівень ${levelCount} · найбільший опір`;
    description = 'На цьому рівні повітря проходить із найбільшим опором.';
  }

  levelTitle.textContent = title;
  levelDescription.textContent = description;
  trainerLevel.textContent = `${String(level).padStart(2, '0')} / ${levelCount}`;
  if (drag) return;
  turnToLevel(level, animate);
}

function endDrag(event) {
  if (drag?.pointerId !== event.pointerId) return;
  drag = null;
  trainerPreview.classList.remove('is-dragging');
  turnToLevel(Number(levelPicker.querySelector('input:checked').value), true);
}

if (context) {
  const observer = new IntersectionObserver((entries) => {
    if (!entries.some((entry) => entry.isIntersecting)) return;
    observer.disconnect();
    sheet.src = 'assets/ysvox-rotation-frames.webp';
    Promise.all([poster.decode(), sheet.decode()]).then(() => {
      framesReady = true;
      renderRotation(currentFrame);
      canvas.hidden = false;
      trainerPreview.classList.add('is-interactive');
      gesture.hidden = false;
    }).catch(() => {
      // Keep the static product image and the native level selection available.
    });
  }, { rootMargin: '480px' });
  observer.observe(trainerPreview);
}

trainerPreview.addEventListener('pointerdown', (event) => {
  if (!framesReady || !event.isPrimary || event.button !== 0) return;
  cancelAnimationFrame(animation);
  trainerPreview.setPointerCapture(event.pointerId);
  drag = { pointerId: event.pointerId, x: event.clientX, frame: currentFrame };
  trainerPreview.classList.add('is-dragging');
});

trainerPreview.addEventListener('pointermove', (event) => {
  if (drag?.pointerId !== event.pointerId) return;
  const framesPerPixel = 80 / trainerPreview.clientWidth;
  const frame = drag.frame + (event.clientX - drag.x) * framesPerPixel;
  renderRotation(frame);

  const index = wrap(Math.round(frame / framesPerLevel), levelCount);
  if (levelInputs[index].checked) return;
  levelInputs[index].checked = true;
  renderLevel(index + 1);
});

trainerPreview.addEventListener('pointerup', endDrag);
trainerPreview.addEventListener('pointercancel', endDrag);
trainerPreview.addEventListener('lostpointercapture', endDrag);

levelPicker.addEventListener('change', (event) => {
  renderLevel(Number(event.target.value));
});
const purchaseDialog = document.getElementById('purchase-dialog');
const purchaseForm = document.getElementById('purchase-form');
const purchaseTitle = document.getElementById('purchase-title');
const purchaseError = document.getElementById('purchase-error');
const purchaseSuccess = document.getElementById('purchase-success');
const purchaseSubmit = purchaseForm.querySelector('button[type="submit"]');
const giftFields = document.getElementById('gift-fields');
const deliveryLabel = document.getElementById('delivery-label');
const deliveryHint = document.getElementById('delivery-hint');
let lastSubmission;

function syncPurchaseFields() {
  const gift = purchaseForm.elements.gift.checked;
  const carrier = purchaseForm.elements.carrier.value;
  giftFields.hidden = !gift;
  giftFields.disabled = !gift;

  deliveryLabel.textContent = carrier === 'ukr' ? 'Індекс відділення' : 'Номер відділення або поштомата';
  deliveryHint.textContent = carrier === 'ukr' ? 'Вкажи п’ятизначний поштовий індекс.' : 'Вкажи тип і номер, щоб я знала, куди відправити замовлення.';
  deliveryHint.hidden = !carrier;
  purchaseForm.elements.delivery.inputMode = carrier === 'ukr' ? 'numeric' : 'text';
  if (carrier === 'ukr') purchaseForm.elements.delivery.pattern = '[0-9]{5}';
  else purchaseForm.elements.delivery.removeAttribute('pattern');
}

purchaseForm.elements.gift.addEventListener('change', syncPurchaseFields);
purchaseForm.elements.carrier.addEventListener('change', syncPurchaseFields);

document.querySelectorAll('[data-purchase]').forEach((button) => {
  button.addEventListener('click', () => {
    purchaseForm.hidden = false;
    purchaseSuccess.hidden = true;
    purchaseError.hidden = true;
    purchaseDialog.setAttribute('aria-describedby', 'purchase-description');
    syncPurchaseFields();
    purchaseDialog.showModal();
    purchaseTitle.focus();
    purchaseDialog.scrollTop = 0;
  });
});

purchaseDialog.querySelectorAll('[data-close-purchase]').forEach((button) => {
  button.addEventListener('click', () => purchaseDialog.close());
});

purchaseForm.addEventListener('submit', async (event) => {
  event.preventDefault();
  if (purchaseSubmit.disabled) return;

  const fields = Object.fromEntries(new FormData(purchaseForm));
  const signature = JSON.stringify(fields);
  if (lastSubmission?.signature !== signature) {
    lastSubmission = { signature, id: crypto.randomUUID() };
  }
  purchaseError.hidden = true;
  purchaseSubmit.disabled = true;
  purchaseSubmit.textContent = 'Надсилаю…';

  try {
    const response = await fetch(purchaseForm.action, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...fields, id: lastSubmission.id }),
    });
    const result = await response.json();
    if (!response.ok || !result.ok) {
      purchaseError.textContent = result.message || 'Не вдалося надіслати замовлення. Спробуй ще раз.';
      purchaseError.hidden = false;
      return;
    }

    purchaseForm.reset();
    lastSubmission = undefined;
    purchaseForm.hidden = true;
    purchaseSuccess.hidden = false;
    purchaseDialog.setAttribute('aria-describedby', 'purchase-thanks');
    document.getElementById('purchase-thanks').focus();
    purchaseDialog.scrollTop = 0;
  } catch {
    purchaseError.textContent = 'Не вдалося надіслати замовлення. Перевір з’єднання та спробуй ще раз.';
    purchaseError.hidden = false;
  } finally {
    purchaseSubmit.disabled = false;
    purchaseSubmit.textContent = 'Надіслати замовлення';
  }
});
function syncControls() {
  renderLevel(Number(levelPicker.querySelector('input:checked').value), false);
}

const navToggle = document.querySelector('.nav-toggle');
const siteNav = document.getElementById('site-nav');
const navDrawer = document.getElementById('site-drawer');
const drawerViewport = window.matchMedia('(max-width: 1160px)');
navToggle.hidden = false;

navToggle.addEventListener('click', () => {
  navDrawer.append(siteNav);
  navDrawer.showModal();
  navToggle.setAttribute('aria-expanded', 'true');
});

navDrawer.addEventListener('close', () => {
  navToggle.after(siteNav);
  navToggle.setAttribute('aria-expanded', 'false');
});

navDrawer.addEventListener('click', (event) => {
  const backdrop = event.target === navDrawer && event.clientX < navDrawer.getBoundingClientRect().left;
  if (backdrop || event.target.closest('#site-nav a')) navDrawer.close();
});

drawerViewport.addEventListener('change', (event) => {
  if (!event.matches && navDrawer.open) navDrawer.close();
});

const careButton = document.getElementById('care-toggle');
const careStatus = document.getElementById('care-status');
const careStill = document.getElementById('care-still');
const careMotion = document.getElementById('care-motion');
const careStates = {
  closed: {
    image: 'assets/ysvox-care-closed.webp',
    video: 'assets/ysvox-care-assemble.mp4',
    alt: 'Зібраний чорний YSVOX із закрученою кришкою.',
    moving: 'Тренажер збирається, кришка закручується',
    status: 'Тренажер зібрано',
    action: 'Розібрати тренажер',
  },
  open: {
    image: 'assets/ysvox-care-open.webp',
    video: 'assets/ysvox-care-disassemble.mp4',
    alt: 'Розібраний YSVOX. Праворуч від корпусу видно регулятор, гайку й окремий мундштук. Кришка розташована за мундштуком, отвором до нього.',
    moving: 'Кришка відкручується, деталі роз’єднуються',
    status: 'Тренажер розібрано для очищення',
    action: 'Зібрати тренажер',
  },
};
let careView = 'closed';
let pendingCareView;

async function showCareView(view) {
  const state = careStates[view];
  careStill.alt = state.alt;
  careStill.src = state.image;
  await careStill.decode().catch(() => {});
  careMotion.classList.remove('is-playing');
  careStatus.textContent = state.status;
  careButton.textContent = state.action;
  careButton.removeAttribute('aria-disabled');
  careView = view;
}

function finishCareMotion() {
  if (!pendingCareView) return;
  const view = pendingCareView;
  pendingCareView = undefined;
  showCareView(view);
}

careButton.addEventListener('click', () => {
  if (careButton.getAttribute('aria-disabled') === 'true') return;
  const next = careView === 'closed' ? 'open' : 'closed';
  careButton.setAttribute('aria-disabled', 'true');
  if (reducedMotion.matches) {
    showCareView(next);
    return;
  }

  pendingCareView = next;
  careStatus.textContent = careStates[next].moving;
  careMotion.src = careStates[next].video;
  careMotion.play().catch(finishCareMotion);
});

careMotion.addEventListener('playing', () => {
  if (pendingCareView) careMotion.classList.add('is-playing');
});
careMotion.addEventListener('ended', finishCareMotion);
careMotion.addEventListener('error', finishCareMotion);
careButton.closest('.care-controls').hidden = false;

window.addEventListener('pageshow', syncControls);
syncControls();
