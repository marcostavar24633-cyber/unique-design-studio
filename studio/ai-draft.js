import { safeUrl } from '../src/engine/util.js';

export function changeContent(draft, element, text, href) {
  const key = element.contentKey;
  if (!Object.hasOwn(draft.content,key)) throw new Error('Содержимое не найдено');
  const original = draft.content[key];
  const value = text.trim();
  if (!value && element.role !== 'image') throw new Error('Введите текст');
  if (value.length > 12000) throw new Error('Сократите текст до 12 000 символов');
  let next = value;
  switch (element.role) {
    case 'heading': case 'text': case 'metric': break;
    case 'image': next = {...original, alt:value}; break;
    case 'action': {
      const url = safeUrl(href);
      if (!url) throw new Error('Проверьте адрес ссылки');
      next = {...original, label:value, href:url};
      break;
    }
    case 'list': next = value.split(/\r?\n/).map(line => line.trim()).filter(Boolean); break;
    default: throw new Error('Тип элемента не поддерживается');
  }
  return {...draft, content:{...draft.content,[key]:next}};
}

// Immutable snapshots share unchanged content, including embedded photos.
export function createDraftHistory() {
  const past = [], future = [];
  return {
    get canUndo() { return past.length > 0; },
    get canRedo() { return future.length > 0; },
    clear() { past.length = future.length = 0; },
    record(current) {
      past.push(current);
      if (past.length > 30) past.shift();
      future.length = 0;
    },
    step(current, redo) {
      const [from,to] = redo ? [future,past] : [past,future];
      if (!from.length) return current;
      to.push(current);
      return from.pop();
    }
  };
}
