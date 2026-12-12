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
