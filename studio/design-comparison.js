import {rankDesignVariants, ARCHETYPES} from '../src/engine/index.js';
import {previewDocument} from './project-library.js';

const reasons = {
  critical:'Меньше критических ошибок.',
  high:'Меньше ошибок высокого приоритета.',
  score:'Выше оценка качества по результатам проверок.',
  similarity:'При равном качестве меньше совпадений с проектами из реестра.',
  tie:'По результатам проверок лидеры равны. Выберите композицию вручную.'
};

export function compareDesigns(raw, registry, apply) {
  const {variants, recommended, reason} = rankDesignVariants(raw,{registry, diverse:true,count:10});
  const id = Number(raw.designVariant);
  const current = Number.isFinite(id) ? Math.min(1000000, Math.max(0, Math.trunc(id))) : 0;
  const dialog = document.createElement('dialog');
  dialog.className = 'design-comparison';
  dialog.setAttribute('aria-labelledby','design-compare-title');
  dialog.innerHTML = `<header><h2 id="design-compare-title">Сравнение дизайна</h2>
    <button type="button" autofocus>Закрыть</button>
    <div role="group" aria-label="Ширина макетов"><button type="button" data-size="1280" aria-pressed="true">Компьютер</button>
    <button type="button" data-size="390" aria-pressed="false">Телефон</button></div></header>
    <p></p><div class="design-choices"></div>
    <small>Миниатюры без анимации. Сначала сравниваем серьёзность ошибок, затем баллы качества. При равных баллах учитываем сходство с реестром. Без запросов к AI.</small>`;
  dialog.querySelector('header button').onclick = () => dialog.close();
  dialog.querySelector('p').textContent = reasons[reason];
  const resize = new ResizeObserver(entries => {
    for (const {target,contentRect} of entries) {
      const frame = target.firstElementChild;
      frame.style.transform = 'scale(' + contentRect.width / frame.offsetWidth + ')';
    }
  });
  const sizes = dialog.querySelectorAll('[data-size]');
  for (const control of sizes) control.onclick = () => {
    dialog.classList.toggle('is-phone',control.dataset.size === '390');
    for (const button of sizes) button.setAttribute('aria-pressed',String(button === control));
  };
  const list = dialog.querySelector('.design-choices');
  for (const [index,item] of variants.entries()) {
    const {variant,generated,quality,similarity} = item;
    const active = variant === current;
    const best = item === recommended && reason !== 'tie';
    const card = document.createElement('article');
    card.innerHTML = `<strong></strong><div class="design-shot"><iframe sandbox="" tabindex="-1" aria-hidden="true"></iframe><span>Загрузка макета…</span></div>
      <h3></h3><p></p><small></small><button type="button"></button>`;
    if (best) card.classList.add('is-recommended');
    card.querySelector('strong').textContent = [active ? 'Текущий' : 'Вариант ' + (index+1), best && 'Рекомендуем'].filter(Boolean).join(' · ');
    const {designDNA,homepage,uniquenessCheck} = generated.concept;
    card.querySelector('h3').textContent = ARCHETYPES[designDNA.primaryArchetype].name;
    card.querySelector('p').textContent = homepage.heroComposition;
    const counts = quality.counts;
    card.querySelector('small').textContent = 'Качество ' + quality.score + '/100 · Критических ошибок ' + counts.critical +
      ' · Высокий приоритет ' + counts.high + (uniquenessCheck.comparedWith.length ? ' · Сходство до ' + Math.round(similarity*100) + '%' : '');
    const frame = card.querySelector('iframe');
    frame.loading = 'lazy';
    frame.title = card.querySelector('h3').textContent;
    frame.addEventListener('load',()=>frame.nextElementSibling?.remove(),{once:true});
    frame.srcdoc = previewDocument(generated.html);
    const issues = quality.findings.filter(f => ['critical','high'].includes(f.severity));
    if (issues.length) {
      const details = document.createElement('details');
      details.innerHTML = '<summary>Что исправить</summary>';
      for (const issue of issues) {
        const row = document.createElement('p');
        row.textContent = issue.message;
        details.append(row);
      }
      card.querySelector('small').after(details);
    }
    resize.observe(frame.parentElement);
    const button = card.querySelector('button');
    button.dataset.variant = variant;
    button.setAttribute('aria-label',active ? 'Оставить текущий' : 'Применить вариант ' + (index+1));
    button.textContent = active ? 'Оставить текущий' : 'Применить';
    button.onclick = () => {
      dialog.close();
      if (!active) apply(variant);
    };
    list.append(card);
  }
  dialog.addEventListener('close',()=>{ resize.disconnect(); dialog.remove(); },{once:true});
  document.body.append(dialog);
  dialog.showModal();
}
