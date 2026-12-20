import { draftFromNiche } from '../src/engine/autopilot.js';

// Use the explicitly selected niche. A previous brief may describe another business.
export function demoFields(raw) {
  const niche = String(raw.niche || '').trim();
  if (!niche) return null;
  if (!/школ|курс|обучен|фотограф|магазин/i.test(niche) && /(?:^|[^а-яё])(?:студия (?:дизайна )?интерьер[а-яё]*|дизайн интерьер[а-яё]*|интерьерный дизайн)(?:$|[^а-яё])/iu.test(niche)) {
    return interiorExample();
  }
  const {project} = draftFromNiche({niche, city:raw.city, tier:raw.tier});
  const fields = {ctaUrl:'#contact'};
  for (const key of ['brand','title','description','mainOffer','targetAudience','cta','servicesTitle',
    'services','advantages','process','faqs','faqTitle','aboutTitle','aboutText']) {
    const value = project[key];
    if (value && (!Array.isArray(value) || value.length)) fields[key] = value;
  }
  return fields;
}

function interiorExample() {
  return {
    title: 'Дизайн интерьера квартиры или дома',
    description: 'Планировка, освещение и материалы для повседневной жизни.',
    cta: 'Обсудить интерьер', ctaUrl: '#contact', servicesTitle: 'Задачи проекта',
    services: [
      ['Планировка', 'Расположение мебели, проходы и места для хранения.'],
      ['Освещение', 'Общий свет и отдельные сценарии для работы и отдыха.'],
      ['Отделка', 'Сочетание материалов, оттенков и фактур.']
    ],
    faqTitle: 'Вопросы о проекте',
    faqs: [
      ['Что подготовить к первой встрече?', 'Пригодятся план помещения и снимки интерьеров, которые вам нравятся.'],
      ['Как учесть мебель, которую хочется оставить?', 'Снимите размеры этих предметов и отметьте, где ими удобно пользоваться.']
    ]
  };
}
