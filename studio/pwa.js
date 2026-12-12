const install = document.getElementById('pwa-install');
let promptEvent;
window.addEventListener('beforeinstallprompt', event => {
  event.preventDefault();
  promptEvent = event;
  if (install) install.hidden = false;
});
install?.addEventListener('click', async () => {
  const event = promptEvent;
  if (!event) return;
  promptEvent = null;
  install.hidden = true;
  try { await event.prompt(); await event.userChoice; } catch { /* Browser may revoke the prompt. */ }
});
window.addEventListener('appinstalled', () => {
  promptEvent = null;
  if (install) install.hidden = true;
});

if ('serviceWorker' in navigator && window.isSecureContext) {
  navigator.serviceWorker.register('./sw.js', {scope:'./'}).then(registration => {
    const showUpdate = () => {
      if (!registration.waiting || !navigator.serviceWorker.controller || document.getElementById('pwa-update')) return;
      const notice = document.createElement('p');
      notice.id = 'pwa-update';
      notice.setAttribute('role', 'status');
      notice.textContent = 'Доступна новая версия. Сохраните проект и закройте все окна студии, затем откройте её снова.';
      document.body.prepend(notice);
    };
    showUpdate();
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
document.body.prepend(networkNotice);
function updateNetworkNotice() {
  networkNotice.hidden = navigator.onLine;
}
window.addEventListener('online', updateNetworkNotice);
window.addEventListener('offline', updateNetworkNotice);
updateNetworkNotice();
