const installButtons = document.querySelectorAll('#pwa-install, #ws-install');
function showInstall(visible) {
  for (const button of installButtons) button.hidden = !visible;
}
let promptEvent;
const standalone = () => window.matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
const appleMobile = /iPad|iPhone|iPod/.test(navigator.userAgent) ||
  (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
if (appleMobile && !standalone()) showInstall(true);
function showAppleInstructions() {
  let notice = document.getElementById('pwa-apple-help');
  if (!notice) {
    notice = document.createElement('p');
    notice.id = 'pwa-apple-help';
    notice.setAttribute('role', 'status');
    notice.textContent = 'На iPhone или iPad откройте студию в Safari, нажмите «Поделиться», затем «На экран Домой».';
    document.body.prepend(notice);
  }
  notice.hidden = false;
}
window.addEventListener('beforeinstallprompt', event => {
  event.preventDefault();
  promptEvent = event;
  showInstall(true);
});
for (const button of installButtons) button.addEventListener('click', async () => {
  const event = promptEvent;
  if (!event) {
    if (appleMobile && !standalone()) showAppleInstructions();
    return;
  }
  promptEvent = null;
  showInstall(false);
  try { await event.prompt(); await event.userChoice; } catch { /* Browser may revoke the prompt. */ }
});
window.addEventListener('appinstalled', () => {
  promptEvent = null;
  showInstall(false);
});

if ('serviceWorker' in navigator && window.isSecureContext) {
  navigator.serviceWorker.register('./sw.js', {scope:'./',updateViaCache:'none'}).then(registration => {
    const showUpdate = () => {
      if (!registration.waiting || !navigator.serviceWorker.controller || document.getElementById('pwa-update')) return;
      const notice = document.createElement('p');
      notice.id = 'pwa-update';
      notice.setAttribute('role', 'status');
      notice.textContent = 'Доступна новая версия. Сохраните проект, закройте все окна студии и откройте её снова.';
      const dismiss = document.createElement('button');
      dismiss.type = 'button';
      dismiss.textContent = 'Позже';
      dismiss.addEventListener('click', () => notice.hidden = true);
      notice.append(dismiss);
      const placeUpdate = () => {
        if (document.body.classList.contains('dashboard-mode')) {
          document.querySelector('.dash-top')?.after(notice);
        } else {
          document.querySelector('.layout > .panel')?.prepend(notice);
        }
      };
      placeUpdate();
      new MutationObserver(placeUpdate).observe(document.body, {attributes:true, attributeFilter:['class']});
    };
    showUpdate();
    let lastCheck = Date.now();
    const checkUpdate = () => {
      if (document.hidden || !navigator.onLine || Date.now() - lastCheck < 60000) return;
      lastCheck = Date.now();
      registration.update().catch(() => {});
    };
    document.addEventListener('visibilitychange', checkUpdate);
    window.addEventListener('online', checkUpdate);
    registration.addEventListener('updatefound', () => {
      const worker = registration.installing;
      worker?.addEventListener('statechange', showUpdate);
    });
  }).catch(error => console.warn('PWA registration failed', error));
}

const networkNotice = document.createElement('p');
networkNotice.id = 'network-offline';
networkNotice.setAttribute('role', 'status');
networkNotice.textContent = 'Нет сети. Можно редактировать локально. Для AI нужно подключение.';
networkNotice.hidden = true;
// In the library, keep the notice in the page flow above the project controls.
function positionNotice() {
  const header = document.querySelector('.dash-top');
  if (header && document.body.classList.contains('dashboard-mode')) {
    if (header.nextElementSibling !== networkNotice) header.after(networkNotice);
  } else if (networkNotice.parentElement !== document.body) {
    document.body.prepend(networkNotice);
  }
}
positionNotice();
new MutationObserver(positionNotice).observe(document.body, {attributes:true, attributeFilter:['class']});
let networkCheck = 0;
let retryTimer;
async function updateNetworkNotice() {
  const revision = ++networkCheck;
  clearTimeout(retryTimer);
  if (!navigator.onLine) {
    networkNotice.textContent = 'Нет сети. Можно редактировать локально. Для AI нужно подключение.';
    networkNotice.hidden = false;
    return;
  }
  if (!navigator.serviceWorker?.controller) {
    networkNotice.hidden = true;
    return;
  }

  // A connected interface does not guarantee that the studio is reachable.
  // HEAD bypasses the GET-only shell cache and sends no account credentials.
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 5000);
  let reachable = false;
  try {
    const response = await fetch('./manifest.webmanifest', {
      method: 'HEAD', credentials: 'omit', cache: 'no-store',
      redirect: 'error', signal: controller.signal
    });
    reachable = response.ok;
  } catch {
    // Stay editable while the origin is unavailable.
  } finally {
    clearTimeout(timeout);
  }
  if (revision !== networkCheck) return;
  networkNotice.hidden = reachable;
  if (!reachable) {
    networkNotice.textContent = 'Нет связи со студией. Можно редактировать локально.';
    if (!document.hidden) retryTimer = setTimeout(updateNetworkNotice, 15000);
  }
}
window.addEventListener('online', updateNetworkNotice);
window.addEventListener('offline', updateNetworkNotice);
document.addEventListener('visibilitychange', () => {
  if (!document.hidden) updateNetworkNotice();
  else clearTimeout(retryTimer);
});
updateNetworkNotice();
