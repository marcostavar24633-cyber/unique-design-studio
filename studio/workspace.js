export function setupWorkspace({ projects, openProject, section, importFile }) {
  const dashboard = document.querySelector('#dashboard');
  const get = selector => dashboard.querySelector(selector);
  const search = get('#ws-dialog');
  const query = get('#ws-query');
  const results = get('#ws-results');
  const health = get('.dash-right');
  const list = get('#ws-list');
  const commands = [...dashboard.querySelectorAll('#dash-nav [data-dash], #dash-nav a, .ws-more a, #ws-import, #ws-health')];
  get('#ws-health').onclick = () => health.showModal();
  get('#ws-import').onclick = importFile;
  for (const dialog of [search, health]) {
    dialog.addEventListener('click', event => {
      if (event.target !== dialog) return;
      const r = dialog.getBoundingClientRect();
      if (event.clientX < r.left || event.clientX > r.right || event.clientY < r.top || event.clientY > r.bottom) dialog.close();
    });
  }
  function displayList(active) {
    list.setAttribute('aria-pressed',String(active));
    get('#dash-projects').classList.toggle('ws-rows',active);
  }
  try { displayList(localStorage.getItem('uds:project-view') === 'list'); } catch {}
  list.onclick = () => {
    const active = list.getAttribute('aria-pressed') !== 'true';
    displayList(active);
    try { localStorage.setItem('uds:project-view',active ? 'list' : 'grid'); } catch {}
  };

  function filterCommands() {
    const term = query.value.toLowerCase().trim();
    results.replaceChildren();
    function add(label, action, group) {
      if (!label.toLowerCase().includes(term)) return;
      const button = document.createElement('button');
      button.type = 'button';
      button.textContent = label;
      const hint = document.createElement('small');
      hint.textContent = group;
      button.append(hint);
      button.onclick = () => { search.close(); action(); };
      results.append(button);
    }
    for (const item of commands) {
      add(item.querySelector('span')?.textContent || item.textContent, () => item.click(), 'Раздел');
    }
    projects().forEach((item, index) => {
      const label = [item.raw.brand, item.raw.niche].filter(Boolean).join(' · ') || 'Без названия';
      add(label, () => openProject(index), 'Проект');
    });
    if (!results.childElementCount) results.textContent = 'Ничего не найдено';
  }
  query.oninput = filterCommands;
  search.addEventListener('keydown', event => {
    const buttons = [...results.querySelectorAll('button')];
    if (event.key === 'Enter' && event.target === query) {
      event.preventDefault();
      buttons[0]?.click();
    }
    if (['ArrowDown','ArrowUp'].includes(event.key) && buttons.length) {
      event.preventDefault();
      const index = buttons.indexOf(document.activeElement);
      const next = event.key === 'ArrowDown' ? index + 1 : (index <= 0 ? buttons.length - 1 : index - 1);
      buttons[next % buttons.length].focus();
    }
  });
  get('#ws-find').onclick = () => {
    query.value = '';
    filterCommands();
    search.showModal();
    query.focus();
  };
  document.addEventListener('keydown', event => {
    if (!document.body.classList.contains('dashboard-mode') || health.open || search.open) return;
    if ((event.ctrlKey || event.metaKey) && event.code === 'KeyK') {
      event.preventDefault();
      get('#ws-find').click();
    }
  });
  dashboard.addEventListener('click', event => {
    if (event.target.closest('[data-dash]')) section();
  });
}
