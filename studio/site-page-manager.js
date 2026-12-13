// DOM adapter for the page session; the host supplies draft and render callbacks.
export function mountSitePageManager(container, {session, readDraft, onChange, createPageDraft = label => ({title:label || 'Новая страница'})}) {
  const doc = container.ownerDocument;
  const panel = doc.createElement('section');
  panel.setAttribute('aria-label','Страницы сайта');
  const select = doc.createElement('select');
  select.setAttribute('aria-label','Активная страница');
  const route = doc.createElement('input');
  route.placeholder='/about/';
  route.setAttribute('aria-label','Новый адрес страницы');
  const label = doc.createElement('input');
  label.setAttribute('aria-label','Название страницы');
  const status = doc.createElement('p');
  status.setAttribute('role','status');
  const controls = [];
  const render = () => {
    const {pages,activePath} = session.snapshot();
    select.replaceChildren(...pages.map(page => {
      const option = doc.createElement('option');
      option.value = page.path;
      option.textContent = page.label ? page.label+' — '+page.path : page.path;
      return option;
    }));
    select.value = activePath;
    label.value = pages.find(page => page.path === activePath)?.label || '';
    controls.forEach(({button,type}) => {
      button.disabled = (activePath === '/' && ['remove','rename'].includes(type)) ||
        (pages.length >= 30 && ['duplicate','add'].includes(type));
    });
  };
  const apply = operation => {
    let state;
    try { state = operation(); }
    catch (error) { status.textContent = 'Не удалось изменить страницу: '+error.message; render(); return; }
    render();
    status.textContent = 'Изменения применены';
    onChange(state);
  };
  select.addEventListener('change',()=>apply(()=>session.select(select.value,readDraft())));
  panel.append(select,route,label);
  for (const [type,title] of [['add','Добавить страницу'],['duplicate','Копировать'],['rename','Изменить адрес'],['label','Сохранить название'],['remove','Удалить страницу']]) {
    const button = doc.createElement('button');
    button.type = 'button';
    button.textContent = title;
    button.addEventListener('click',()=>apply(()=>session.edit({type,path:session.snapshot().activePath,newPath:route.value.trim(),label:label.value,...(type === 'add' ? {project:createPageDraft(label.value.trim())} : {})},readDraft())));
    controls.push({button,type});
    panel.append(button);
  }
  panel.append(status);
  container.append(panel);
  render();
  return {refresh:render,dispose:()=>panel.remove()};
}
