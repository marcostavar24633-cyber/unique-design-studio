// Design Brief → Design DNA → структура главной → антишаблонная проверка (§2–§9 спецификации).
import { ARCHETYPES, BUTTONS, DIRECTIONS, GENERIC_NICHE, LEGACY_FAMILIES, MOTION_LABELS, NAV_LABELS, NICHES, ROLES, SHAPES, TYPES, WEB_FONTS, WEB_FONT_PAIRS } from './data.js';
import { contrast, ensureContrast, hexToHsl, hslToHex, mix, readableOn, rgba } from './color.js';
import { normalizeProject } from './project.js';
import { BRAND_FONT_WEIGHTS, BRANDS } from './brands.js';
import { between, hash, pick, stream, uniq } from './util.js';
import { conceptIdentity, contextSignals } from './context.js';
import { SECTION_LABELS, normalizeReferences } from './library.js';
import { chooseMotion } from './motion.js';
import { commerceEnabled } from './commerce.js';
import { chooseMechanic } from './mechanics.js';
import { chooseForms } from './forms.js';
import { chooseTextEffect } from './text-effects.js';
import { chooseGraphicDirection, GRAPHIC_DIRECTIONS } from './graphic-art-direction.js';
import { chooseCinematicLayers } from './cinematic/visual-layers.js';
import { chooseTransition } from './cinematic/transitions.js';
import { choosePhotoComposition, chooseSectionCompositions, chooseVariety } from './variety.js';
import { chooseEffects } from './effects.js';
import { chooseSectionBackdrops } from './section-backdrops.js';
import { chooseTypography, LAYOUT_ORDER_FAMILY, SECTION_LAYOUTS, SECTION_LAYOUT_IDS } from './typography-layout.js';
import { ART_DIRECTION_PRESETS, applyArtDirectionPreset } from './art-direction-presets.js';

const artDirectionFor = project => {
  const id = project.passthrough?.artDirectionPreset;
  return Object.hasOwn(ART_DIRECTION_PRESETS, id) ? ART_DIRECTION_PRESETS[id] : null;
};

// ---------- Ниша ----------
export function detectNiche(project) {
  const niche = project.niche.toLowerCase();
  const rest = `${project.brand} ${project.description} ${project.mainOffer}`.toLowerCase();
  let best = null;
  for (const profile of NICHES) {
    const hit = kw => text => (kw instanceof RegExp ? kw.test(text) : text.includes(kw));
    const matched = profile.kw.filter(kw => hit(kw)(niche));
    const weak = profile.kw.filter(kw => !hit(kw)(niche) && hit(kw)(rest));
    const score = matched.length * 3 + weak.length;
    if (score > 0 && (!best || score > best.score)) best = { profile, score };
  }
  return best ? best.profile : GENERIC_NICHE;
}

function contentSignals(p) {
  return {
    items: p.services.length,
    prices: p.services.some(i => i.price),
    itemImages: p.services.filter(i => i.image).length,
    gallery: p.gallery.length,
    heroImage: Boolean(p.images.hero),
    form: Boolean(p.formAction || p.contacts.email),
    process: p.process.length,
    about: Boolean(p.aboutText),
    advantages: p.advantages.length,
    faqs: p.faqs.length,
    testimonials: p.testimonials.length,
    team: p.team.length,
    stats: p.stats.length,
    pricing: p.pricing.filter(item => item.price).length,
    cases: p.cases.length,
    comparisons: p.comparisons.length,
    metrics: p.metrics.length,
    beforeAfter: p.beforeAfter.length,
    calculator: p.calculator.base !== null && p.calculator.perUnit !== null && Boolean(p.calculator.unitLabel),
    quiz: p.passthrough?.quiz?.enabled === true && p.services.filter(item => item.title).length >= 2,
    contacts: Boolean(p.contacts.phone || p.contacts.email || p.contacts.address),
  };
}

// ---------- Выбор архитектуры ----------
function rankArchetypes(project, profile, s, refs = []) {
  const score = Object.fromEntries(Object.keys(ARCHETYPES).map(id => [id, 0]));
  const reasons = Object.fromEntries(Object.keys(ARCHETYPES).map(id => [id, []]));
  const add = (id, n, why) => { score[id] += n; if (why) reasons[id].push(why); };
  [10, 7, 5, 3].forEach((n, i) => profile.candidates[i] && add(profile.candidates[i], n));
  if (s.items >= 6) { add('catalog', 4, `в проекте ${s.items} позиций — ассортимент нужно показать сразу`); add('product-first', 1); }
  if (s.prices) { add('product-first', 3, 'у позиций указаны цены — товар и покупка выносятся в центр'); add('catalog', 2); }
  if (s.gallery >= 3 || s.heroImage) { add('immersive', 3, 'есть сильный визуальный материал'); add('editorial', 1); }
  if (s.form) add('split-utility', 3, 'настроен приём заявок — инструмент действия можно вынести на первый экран');
  if (s.process >= 4 && s.about) add('storytelling', 2, 'есть история и этапы — материал для последовательного рассказа');
  if (!s.items && !s.gallery) add('minimal', 4, 'контента немного — лишние блоки только отвлекут от действия');
  if (s.advantages >= 2) add('proof-led', 4, 'есть конкретные преимущества — можно начать с проверяемых доказательств');
  if (s.items >= 2) add('service-picker', 3, 'несколько услуг можно сразу превратить в понятный выбор');
  if (s.gallery >= 2 || s.heroImage) add('portfolio-mosaic', 4, 'в проекте есть реальные изображения для портфолио-мозаики');
  if (s.process >= 2) add('process-roadmap', 4, 'описаны этапы работы для наглядного маршрута');
  if (s.contacts) add('local-presence', 4, 'указаны реальные контакты для локального первого экрана');
  if (s.form) add('appointment-first', 4, 'настроен приём обращений для записи с первого экрана');
  if (s.process >= 3 && s.about) add('story-timeline', 4, 'есть и история компании, и несколько этапов для временной шкалы');
  if (s.prices && s.items >= 2) add('price-comparison', 5, 'несколько позиций с реальными ценами подходят для сравнения');
  if (s.about && project.brandCharacter) add('brand-manifesto', 3, 'описаны история и характер бренда для авторского манифеста');
  if (s.items && project.cta) add('campaign-landing', 3, 'заданы предложение и действие для целевой кампании');
  if (s.faqs >= 2) add('faq-first', 5, 'есть реальные ответы на частые вопросы для первого экрана');
  if (s.advantages >= 3) add('feature-grid', 4, 'несколько преимуществ можно раскрыть сеткой без добавления вымышленных фактов');
  if (s.items >= 4) add('service-directory', 3, 'несколько услуг можно собрать в быстрый нумерованный указатель');
  if (s.prices && s.items >= 3) add('pricing-cards', 4, 'есть несколько реальных цен для самостоятельных карточек предложения');
  if (s.gallery >= 1) add('portfolio-feature', 2, 'есть изображения для выделения одной главной работы');
  if (s.contacts) add('contact-hub', 2, 'контакты можно показать как отдельные способы связи');
  if (s.form) add('quick-form', 3, 'настроена реальная форма, подходящая для короткой заявки на первом экране');
  if (s.heroImage) add('cover-story', 2, 'главное изображение подходит для обложечной подачи');
  if (s.heroImage) add('split-screen', 2, 'главное изображение можно выделить в отдельную половину экрана');
  if (project.brandCharacter || project.mainOffer) add('type-statement', 2, 'есть содержательная фраза для крупного типографического заявления');
  // Класс проекта: премиум и люкс тяготеют к журнальной подаче, крупному визуалу и тишине вокруг предложения.
  if (project.tier === 'premium') { add('editorial', 3, 'премиум-класс — авторская журнальная подача'); add('immersive', 2); add('minimal', 1); }
  if (project.tier === 'luxury') {
    add('editorial', 5, 'люкс — редакционная подача, воздух и типографика вместо плотного каталога');
    add('immersive', 4, 'люкс — крупный визуал и атмосфера'); add('minimal', 3); add('asymmetric', 2);
    add('catalog', -3); add('product-first', -2); add('brutalist', -6); add('split-utility', -2);
  }
  // Контекст: характер бренда, аудитория и задача страницы — небольшие поправки к нишевой оценке.
  for (const sig of contextSignals(project)) add(sig.id, sig.n, sig.why);
  const artDirection = artDirectionFor(project);
  for (const [index, id] of (artDirection?.archetypes || []).entries()) {
    add(id, index === 0 ? 18 : 6, `сценарий «${artDirection.label}» задаёт такую композицию первого экрана`);
  }
  // Изученные сайты из библиотеки — это конкурентная среда: композицию их первого экрана не повторяем.
  for (const ref of refs) if (ref.traits.archetypes[0]) add(ref.traits.archetypes[0], -4);
  const arch = project.architecture;
  let ids = Object.keys(ARCHETYPES);
  if (arch.mode === 'family') ids = LEGACY_FAMILIES[arch.family];
  const ranked = ids.map((id, i) => ({ id, score: score[id], reasons: reasons[id], i }))
    .sort((a, b) => b.score - a.score || a.i - b.i);
  if (arch.mode === 'exact') return [{ id: arch.exact, score: 99, reasons: reasons[arch.exact] }, ...ranked.filter(r => r.id !== arch.exact)];
  return ranked;
}

// ---------- Палитра ----------
export function buildPalette(directionId, seed, { accent = '' } = {}) {
  const dir = DIRECTIONS[directionId];
  const r = stream(seed, `palette:${directionId}`);
  const [bh, bs, bl] = dir.bg.map(range => between(r, range));
  const dark = bl < 50;
  const bg = hslToHex(bh, bs, bl);
  const surface = dark ? hslToHex(bh, bs, bl + 5) : bl >= 97 ? hslToHex(bh, Math.min(bs + 4, 30), bl - 3.5) : hslToHex(bh, bs * 0.5, 99);
  const text = hslToHex(bh, Math.min(bs, 22), dark ? 93 : 11);
  let ac = accent || hslToHex(...dir.ac.map(range => between(r, range)));
  if (!accent) ac = ensureContrast(ac, bg, 3.1);
  return finishPalette(dark, bg, surface, text, mix(text, bg, 0.38), ac);
}

/** Фирменная палитра живого проекта (brands.js). Цвета бренда сохраняются,
 *  а текст и вторичный текст при необходимости подтягиваются до контраста WCAG. */
export function buildBrandPalette(brand, { accent = '' } = {}) {
  const dark = brand.mode === 'dark';
  let text = ensureContrast(brand.text, brand.bg, 7);
  text = ensureContrast(text, brand.surface, 4.6);
  return finishPalette(dark, brand.bg, brand.surface, text, brand.muted, accent || brand.accent);
}

function finishPalette(dark, bg, surface, text, mutedBase, ac) {
  // Тонированная поверхность (блок контактов, карточки преимуществ) — третий фон: вторичный и акцентный текст
  // выверяются и по ней. Проверка раскладки в браузере нашла 4,08:1 на ней при норме 4,5:1.
  const tint = mix(bg, ac, dark ? 0.16 : 0.1);
  let muted = ensureContrast(mutedBase, bg, 4.6);
  muted = ensureContrast(muted, surface, 4.6);
  muted = ensureContrast(muted, tint, 4.6);
  let accentText = readableOn(ac, hslToHex(hexToHsl(ac)[0], 30, 8), '#ffffff');
  // На средних по светлоте акцентах тонированный тёмный не дотягивает до 4.5:1 — берём чистый чёрный или белый.
  if (contrast(accentText, ac) < 4.5) accentText = readableOn(ac, '#000000', '#ffffff');
  let accentInk = ensureContrast(ac, bg, 4.6);
  accentInk = ensureContrast(accentInk, surface, 4.6);
  accentInk = ensureContrast(accentInk, tint, 4.6);
  return {
    mode: dark ? 'dark' : 'light', bg, surface, text, muted, accent: ac, accentText, accentInk, tint,
    border: rgba(text, dark ? 0.2 : 0.16), focus: accentInk,
    pairs: [
      ['текст / фон', text, bg], ['текст / поверхность', text, surface], ['вторичный текст / фон', muted, bg],
      ['вторичный текст / поверхность', muted, surface], ['текст кнопки / акцент', accentText, ac],
      ['акцентный текст / фон', accentInk, bg], ['текст / тонированная поверхность', text, tint],
      ['вторичный текст / тонированная поверхность', muted, tint], ['акцентный текст / тонированная поверхность', accentInk, tint],
    ].map(([name, fg, bgc]) => ({ name, fg, bg: bgc, ratio: Math.round(contrast(fg, bgc) * 100) / 100 })),
  };
}

// ---------- Композиция решения ----------
function compose(project, profile, ranked, seed, avoid) {
  const pool = ranked.filter(r => !avoid.archetypes.includes(r.id));
  const primary = (project.architecture.mode === 'exact' ? ranked[0] : pool[0] || ranked[0]).id;
  const arch = ARCHETYPES[primary];
  const secondaryPick = project.secondaryArchitecture && project.secondaryArchitecture !== primary
    ? project.secondaryArchitecture
    : (avoid.secondaryHint && avoid.secondaryHint !== primary ? avoid.secondaryHint : (ranked.find(r => r.id !== primary && r.score > 0) || {}).id) || '';
  const artDirection = artDirectionFor(project);
  const requestedPlacement = project.passthrough?.heroPlacement;
  const presetPlacement = artDirection?.placements?.[primary];
  const preferredPlacement = Object.hasOwn(arch.placements, requestedPlacement) ? requestedPlacement
    : Object.hasOwn(arch.placements, presetPlacement) ? presetPlacement : '';
  const placements = Object.keys(arch.placements);
  const wideText = new Set(['headline-over-figure','type-wall','center-stack','chapter-index','proof-band','picker-under','roadmap-row','address-strip','form-under','timeline-under','compare-table','manifesto-center','campaign-center','faq-under','feature-band','service-columns','price-three','contact-strip','form-inline','type-center']);
  const suitable = project.title.length > 85 ? placements.filter(id => wideText.has(id)) : [];
  const automatic = suitable.some(id => !avoid.placements.includes(id)) ? suitable : placements;
  const placements = Object.keys(arch.placements);
  const wideText = new Set(['headline-over-figure','type-wall','center-stack','chapter-index','proof-band','picker-under','roadmap-row','address-strip','form-under','timeline-under','compare-table','manifesto-center','campaign-center','faq-under','feature-band','service-columns','price-three','contact-strip','form-inline','type-center']);
  const suitable = project.title.length > 85 ? placements.filter(id => wideText.has(id)) : [];
  const automatic = suitable.some(id => !avoid.placements.includes(id)) ? suitable : placements;
  const placement = preferredPlacement && !avoid.placements.includes(preferredPlacement)
    ? preferredPlacement
    : pick(stream(seed, 'placement'), automatic, avoid.placements);
  // Премиум и люкс: контрастная дидона и старостильная антиква впереди нишевых характеров.
  const tierTypes = { premium: ['serif-editorial', 'didone-contrast', 'geometric-clean'], luxury: ['didone-contrast', 'serif-editorial'] }[project.tier];
  const tierPool = tierTypes ? tierTypes.filter(t => arch.types.includes(t)) : [];
  const typePool = tierPool.length ? tierPool : profile.types.filter(t => arch.types.includes(t));
  const typeCharacter = pick(stream(seed, 'type'), typePool.length ? typePool : arch.types, avoid.types);
  const presetNav = project.passthrough?.navStyle;
  const nav = Object.hasOwn(NAV_LABELS, presetNav) ? presetNav : pick(stream(seed, 'nav'), arch.navs, avoid.navs);
  let dirPool = artDirection?.directions?.length ? artDirection.directions : profile.directions;
  // Люкс: сдержанные «галерейные» и глубокие направления; тёмный фон с золотом по-прежнему не по умолчанию.
  if (!artDirection && project.tier === 'luxury') dirPool = ['gallery-white', 'gallery-black', 'aubergine', 'night-sky', 'warm-paper', 'chestnut'];
  if (!artDirection && project.tier === 'premium') dirPool = [...new Set([...profile.directions, 'gallery-white', 'aubergine', 'warm-paper'])];
  if (project.palette !== 'auto') {
    const byMode = dirPool.filter(d => DIRECTIONS[d].mode === project.palette);
    dirPool = byMode.length ? byMode : Object.keys(DIRECTIONS).filter(d => DIRECTIONS[d].mode === project.palette);
  }
  let direction;
  if (project.accent) {
    // Акцент задан в проекте: берём направление с ближайшим по тону акцентом, чтобы фон его поддерживал.
    const hue = hexToHsl(project.accent)[0];
    const dist = d => { const [a, b] = DIRECTIONS[d].ac[0]; const mid = (a + b) / 2; const x = Math.abs(hue - mid) % 360; return Math.min(x, 360 - x); };
    const sorted = [...dirPool].sort((a, b) => dist(a) - dist(b));
    direction = sorted.find(d => !avoid.directions.includes(d)) || sorted[0];
  } else direction = pick(stream(seed, 'direction'), dirPool, avoid.directions);
  const tierShapes = project.tier === 'luxury' ? arch.shapes.filter(x => x !== 'round') : arch.shapes;
  const shape = pick(stream(seed, 'shape'), tierShapes.length ? tierShapes : arch.shapes, avoid.shapes);
  const motif = pick(stream(seed, 'motif'), profile.motifs);
  // Ручной стиль кнопок владельца главнее; авто-выбор: брутализм — плакатная, люкс — сдержанные,
  // журнальные архитектуры — контурные и текстовые, остальные — весь спектр активных стилей.
  const button = Object.hasOwn(BUTTONS, project.passthrough?.buttonStyle) ? project.passthrough.buttonStyle
    : primary === 'brutalist' ? 'block'
    : project.tier === 'luxury' ? pick(stream(seed, 'button'), ['outline', 'underline'])
    : pick(stream(seed, 'button'), primary === 'editorial' || primary === 'storytelling'
      ? ['solid', 'outline', 'underline', 'double', 'slide', 'arrow', 'ghost']
      : ['solid', 'outline', 'pill', 'gradient', 'glow', 'press', 'arrow', 'slide', 'glass', 'neon', 'inset', 'ghost']);
  // Вариант подачи секций — отдельная композиционная ось, а не только оформление hero.
  // 15 раскладок секций; ручной выбор владельца главнее (passthrough.sectionLayout).
  const sectionLayout = Object.hasOwn(SECTION_LAYOUTS, project.passthrough?.sectionLayout) ? project.passthrough.sectionLayout : pick(stream(seed, 'section-layout'), SECTION_LAYOUT_IDS, avoid.sectionLayouts || []);
  return { primary, secondary: secondaryPick, placement, typeCharacter, nav, direction, shape, motif, button, sectionLayout };
}

export const fingerprintOf = d => ({
  archetype: d.primary,
  placement: d.placement,
  typeCharacter: d.typeCharacter,
  nav: d.nav,
  colorDirection: d.direction,
  shape: d.shape,
  motif: d.motif,
  button: d.button,
  motion: ARCHETYPES[d.primary].motion,
  sectionLayout: d.sectionLayout || 'editorial',
});

const tripleEqual = (a, b) => a.archetype === b.archetype && a.placement === b.placement && a.typeCharacter === b.typeCharacter;

/** Доля совпавших признаков визуального характера (0…1) — для отчёта о похожести.
 *  Старые записи реестра без новых полей совместимы: отсутствующие признаки не учитываются. */
export function similarity(a, b) {
  const w = { archetype: 3, placement: 2, typeCharacter: 2, nav: 1, colorDirection: 1, shape: 1, motif: 1, button: 1, motion: 1, sectionLayout: 1, sectionOrder: 2 };
  let total = 0, same = 0;
  for (const [k, v] of Object.entries(w)) {
    if (a[k] == null || b[k] == null || a[k] === '' || b[k] === '') continue;
    total += v;
    if (a[k] === b[k]) same += v;
    else if (k === 'sectionOrder' && typeof a[k] === 'string' && typeof b[k] === 'string') {
      // Compare relative order of shared sections, not only exact serialized equality.
      const left = [...new Set(a[k].split('>').filter(Boolean))];
      const right = [...new Set(b[k].split('>').filter(Boolean))];
      const shared = left.filter(id => right.includes(id));
      let pairs = 0, aligned = 0;
      for (let i = 0; i < shared.length; i++) {
        for (let j = i + 1; j < shared.length; j++) {
          pairs++;
          if (right.indexOf(shared[i]) < right.indexOf(shared[j])) aligned++;
        }
      }
      const coverage = shared.length / Math.max(left.length, right.length, 1);
      if (pairs) same += v * coverage * aligned / pairs;
    }
  }
  return total ? Math.round((same / total) * 100) / 100 : 0;
}

// ---------- Секции ----------
function sectionOrder(project, profile, arch, s, sectionLayout = 'editorial', seed = hash(project.id || project.brand)) {
  const has = {
    about: s.about, items: s.items > 0, advantages: s.advantages > 0, process: s.process > 0,
    gallery: s.gallery > 0, pricing: s.pricing > 0, cases: s.cases > 0, comparisons: s.comparisons > 0, metrics: s.metrics > 0, beforeAfter: s.beforeAfter > 0, calculator: s.calculator, quiz: s.quiz, faq: s.faqs > 0, testimonials: s.testimonials > 0, team: s.team > 0, stats: s.stats > 0, contact: true,
  };
  // Ведущие секции ниши сохраняют приоритет. Внутри выбранного ритма есть
  // два редакционных маршрута: порядок не сводится к одной схеме на всю нишу.
  const lead = uniq(profile.lead || []).filter(id => id !== 'contact' && has[id]);
  const base = uniq([...arch.order, 'pricing', 'cases', 'comparisons', 'metrics', 'beforeAfter', 'calculator', 'quiz', 'testimonials', 'team', 'stats']).filter(id => id !== 'contact' && has[id] && !lead.includes(id));
  const preferences = {
    editorial: [
      ['about', 'gallery', 'items', 'pricing', 'cases', 'comparisons', 'metrics', 'beforeAfter', 'calculator', 'quiz', 'testimonials', 'advantages', 'process', 'team', 'stats', 'faq'],
      ['gallery', 'about', 'advantages', 'items', 'cases', 'comparisons', 'beforeAfter', 'pricing', 'testimonials', 'process', 'metrics', 'stats', 'team', 'quiz', 'calculator', 'faq'],
    ],
    offset: [
      ['gallery', 'advantages', 'about', 'items', 'pricing', 'cases', 'faq', 'process'],
      ['advantages', 'gallery', 'items', 'about', 'cases', 'pricing', 'process', 'faq'],
    ],
    framed: [
      ['items', 'advantages', 'process', 'gallery', 'pricing', 'cases', 'about', 'faq'],
      ['process', 'items', 'gallery', 'advantages', 'pricing', 'cases', 'about', 'faq'],
    ],
    quiet: [
      ['about', 'process', 'pricing', 'cases', 'faq', 'advantages', 'items', 'gallery'],
      ['faq', 'about', 'advantages', 'process', 'cases', 'pricing', 'gallery', 'items'],
    ],
  }[LAYOUT_ORDER_FAMILY[sectionLayout] || sectionLayout] || [['about', 'items', 'advantages', 'process', 'gallery', 'faq']];
  const preference = pick(stream(seed, 'section-order-variant'), preferences);
  const rank = id => { const i = preference.indexOf(id); return i < 0 ? preference.length : i; };
  const rest = base.map((id, index) => ({ id, index }))
    .sort((a, b) => rank(a.id) - rank(b.id) || a.index - b.index)
    .map(x => x.id);
  return [...lead, ...rest, 'contact'];
}

/** Ручной порядок секций (перетаскивание в редакторе). Принимает массив id или строку «a>b>c».
 *  Неизвестные и отсутствующие секции отбрасываются, новые секции встают на автоматические места,
 *  контакты всегда последние: так сохранённый порядок не ломается при изменении содержимого. */
export function applyManualOrder(order, manual) {
  const list = Array.isArray(manual) ? manual : typeof manual === 'string' ? manual.split(/[>,\s]+/) : null;
  if (!list) return null;
  const wanted = uniq(list.map(String)).filter(id => id !== 'contact' && order.includes(id));
  if (!wanted.length) return null;
  const out = [...wanted];
  for (const [i, id] of order.entries()) {
    if (id === 'contact' || out.includes(id)) continue;
    // Новая секция встаёт после своего автоматического предшественника.
    const prev = order.slice(0, i).reverse().find(x => out.includes(x));
    out.splice(prev ? out.indexOf(prev) + 1 : 0, 0, id);
  }
  return [...out, 'contact'];
}

// ---------- Главная функция ----------
export function buildConcept(input, options = {}) {
  const { registry: inputRegistry = [], neighbors: inputNeighbors = 2, references } = options && typeof options === 'object' ? options : {};
  const registry = Array.isArray(inputRegistry) ? inputRegistry : [];
  let requestedNeighbors = NaN;
  try { requestedNeighbors = Number(inputNeighbors); } catch { /* use default registry depth */ }
  const neighbors = Number.isFinite(requestedNeighbors) ? Math.max(0, Math.min(100, Math.floor(requestedNeighbors))) : 2;
  const project = applyArtDirectionPreset(normalizeProject(input));
  const profile = detectNiche(project);
  const s = contentSignals(project);
  // Профили библиотеки шаблонов: из опции или из поля проекта designReferences (сохраняется в экспорте).
  const refs = normalizeReferences(references ?? project.passthrough.designReferences);
  const ranked = rankArchetypes(project, profile, s, refs);
  // Повторная генерация может осознанно запросить новый дизайн, сохраняя его номер в экспорте.
  // Без designVariant старые проекты остаются полностью воспроизводимыми.
  const requestedVariant = Number(project.passthrough?.designVariant);
  const designVariant = Number.isFinite(requestedVariant) ? Math.max(0, Math.min(1_000_000, Math.trunc(requestedVariant))) : 0;
  // Explicit variants can rotate among similarly suitable architectures, not just colors.
  // Keep manually selected architectures and art-direction presets authoritative.
  if (designVariant && project.architecture.mode !== 'exact' && !artDirectionFor(project)) {
    const eligible = ranked.filter(r => r.score > 0 && r.score >= ranked[0].score - 5);
    if (eligible.length > 1) {
      const selected = eligible[designVariant % eligible.length];
      ranked.splice(ranked.indexOf(selected), 1);
      ranked.unshift(selected);
    }
  }
  const seed = hash(`${project.brand}|${project.niche}${designVariant ? `|variant:${designVariant}` : ''}`);
  const others = registry.filter(e => e && e.fingerprint && e.id !== project.id);
  const near = neighbors > 0 ? others.slice(-neighbors) : [];

  const avoid = { archetypes: [], placements: [], types: [], navs: [], directions: [], shapes: [], sectionLayouts: [] };
  // Фирменный характер источников не переносим: их типографику и форму элементов исключаем из выбора,
  // а их архитектуру используем только как вспомогательную — от неё берётся подача блоков, но не первый экран.
  for (const ref of refs) {
    if (ref.traits.typeCharacter) avoid.types.push(ref.traits.typeCharacter);
    if (ref.traits.shape) avoid.shapes.push(ref.traits.shape);
    if (!avoid.secondaryHint && ref.traits.archetypes[0]) avoid.secondaryHint = ref.traits.archetypes[0];
  }
  const repeated = [], actions = [];
  let design = compose(project, profile, ranked, seed, avoid);

  // Жёсткое правило §5: с соседними проектами нельзя одновременно повторять архитектуру hero,
  // расположение основного визуала и характер типографической иерархии.
  for (let guard = 0; guard < 8; guard++) {
    const fp = fingerprintOf(design);
    const clash = near.find(n => tripleEqual(fp, n.fingerprint));
    if (!clash) break;
    const who = clash.brand || clash.id;
    if (guard === 0 || !repeated.some(t => t.includes(who))) {
      repeated.push(`С проектом «${who}» совпали одновременно архитектура hero (${ARCHETYPES[fp.archetype].name}), расположение визуала и характер типографики`);
    }
    const before = design;
    const canSwitchArch = project.architecture.mode !== 'exact'
      && ranked.some(r => r.id !== fp.archetype && !avoid.archetypes.includes(r.id) && r.score > 0);
    if (canSwitchArch) avoid.archetypes.push(fp.archetype);
    else if (Object.keys(ARCHETYPES[fp.archetype].placements).some(k => k !== fp.placement && !avoid.placements.includes(k))) avoid.placements.push(fp.placement);
    else avoid.types.push(fp.typeCharacter);
    design = compose(project, profile, ranked, seed, avoid);
    if (design.primary !== before.primary) actions.push(`Пересобрана композиция: архитектура ${ARCHETYPES[before.primary].name} заменена на ${ARCHETYPES[design.primary].name}`);
    else if (design.placement !== before.placement) actions.push(`Изменено расположение основного визуала: «${ARCHETYPES[design.primary].placements[design.placement]}»`);
    else if (design.typeCharacter !== before.typeCharacter) actions.push(`Изменён характер типографической иерархии: ${TYPES[design.typeCharacter].label}`);
  }
  // Баланс по всему реестру, а не только по соседям: если архитектуру уже заняли два и более проекта,
  // а среди уместных для ниши есть менее занятая и почти такая же по оценке, — берём её.
  if (project.architecture.mode !== 'exact' && others.length) {
    const usage = {};
    for (const e of others) usage[e.fingerprint.archetype] = (usage[e.fingerprint.archetype] || 0) + 1;
    const cur = ranked.find(r => r.id === design.primary);
    const used = usage[design.primary] || 0;
    if (cur && used >= 2) {
      const alt = ranked.find(r => r.id !== design.primary && r.score > 0 && r.score >= cur.score - 5
        && (usage[r.id] || 0) < used && !avoid.archetypes.includes(r.id));
      if (alt) {
        const skip = ranked.slice(0, ranked.indexOf(alt)).map(r => r.id);
        const trialAvoid = { ...avoid, archetypes: uniq([...avoid.archetypes, ...skip]) };
        const trial = compose(project, profile, ranked, seed, trialAvoid);
        if (trial.primary === alt.id && !near.some(n => tripleEqual(fingerprintOf(trial), n.fingerprint))) {
          repeated.push(`Архитектура ${ARCHETYPES[design.primary].name} уже используется в ${used} проектах реестра`);
          actions.push(`Для разнообразия реестра выбрана близкая по уместности архитектура ${ARCHETYPES[alt.id].name} вместо ${ARCHETYPES[design.primary].name}`);
          avoid.archetypes = trialAvoid.archetypes;
          design = trial;
        }
      }
    }
    // Тот же первый экран (архитектура + расположение визуала), что у любого более раннего проекта, — меняем расположение.
    const twin = others.find(e => e.fingerprint.archetype === design.primary && e.fingerprint.placement === design.placement);
    if (twin && Object.keys(ARCHETYPES[design.primary].placements).length > 1) {
      const trial = compose(project, profile, ranked, seed, { ...avoid, placements: uniq([...avoid.placements, design.placement]) });
      if (trial.primary === design.primary && trial.placement !== design.placement && !near.some(n => tripleEqual(fingerprintOf(trial), n.fingerprint))) {
        repeated.push(`Первый экран совпадал с проектом «${twin.brand || twin.id}»: та же архитектура и расположение визуала`);
        actions.push(`Изменено расположение основного визуала: «${ARCHETYPES[trial.primary].placements[trial.placement]}»`);
        avoid.placements = uniq([...avoid.placements, design.placement]);
        design = trial;
      }
    }
  }
  // Главный экран (архитектура + расположение визуала) не должен повторять ни один проект реестра.
  // Если свободных расположений у выбранной архитектуры не осталось — берём следующую уместную для ниши
  // архитектуру, у которой свободный первый экран ещё есть.
  if (project.architecture.mode !== 'exact' && others.length) {
    const taken = new Set(others.map(e => `${e.fingerprint.archetype}/${e.fingerprint.placement}`));
    const heroOf = d => `${d.primary}/${d.placement}`;
    if (taken.has(heroOf(design))) {
      const twin = others.find(e => `${e.fingerprint.archetype}/${e.fingerprint.placement}` === heroOf(design));
      const candidates = [ranked.find(r => r.id === design.primary), ...ranked.filter(r => r.id !== design.primary && r.score > 0 && !avoid.archetypes.includes(r.id))].filter(Boolean);
      let fixed = false;
      for (const cand of candidates) {
        const occupied = Object.keys(ARCHETYPES[cand.id].placements).filter(k => taken.has(`${cand.id}/${k}`));
        if (occupied.length === Object.keys(ARCHETYPES[cand.id].placements).length) continue;
        const trialAvoid = { ...avoid, archetypes: uniq([...avoid.archetypes, ...ranked.slice(0, ranked.indexOf(cand)).map(r => r.id)]), placements: occupied };
        const trial = compose(project, profile, ranked, seed, trialAvoid);
        if (trial.primary !== cand.id || taken.has(heroOf(trial)) || near.some(n => tripleEqual(fingerprintOf(trial), n.fingerprint))) continue;
        repeated.push(`Первый экран совпадал с проектом «${twin.brand || twin.id}»: ${ARCHETYPES[design.primary].name}, то же расположение визуала`);
        actions.push(trial.primary === design.primary
          ? `Изменено расположение основного визуала: «${ARCHETYPES[trial.primary].placements[trial.placement]}»`
          : `Свободных композиций у архитектуры ${ARCHETYPES[design.primary].name} не осталось — выбрана ${ARCHETYPES[trial.primary].name} с собственным первым экраном`);
        avoid.archetypes = trialAvoid.archetypes;
        design = trial; fixed = true;
        break;
      }
      if (!fixed) repeated.push(`Первый экран повторяет проект «${twin.brand || twin.id}»: все уместные для ниши композиции уже заняты в реестре`);
    }
  }
  const unresolved = near.some(n => tripleEqual(fingerprintOf(design), n.fingerprint));

  // Мягкие отличия от непосредственно предыдущего проекта: навигация, цвет, форма.
  const prev = near[near.length - 1];
  if (prev) {
    const soft = [
      ['nav', 'navs', 'nav', 'навигационный паттерн', v => NAV_LABELS[v]],
      ['direction', 'directions', 'colorDirection', 'цветовое направление', v => DIRECTIONS[v].label],
      ['shape', 'shapes', 'shape', 'форма элементов', v => SHAPES[v].label],
      ['sectionLayout', 'sectionLayouts', 'sectionLayout', 'композиция секций', v => SECTION_LAYOUTS[v]],
    ];
    for (const [key, avoidKey, fpKey, label, describe] of soft) {
      if (design[key] !== prev.fingerprint[fpKey]) continue;
      if (key === 'direction' && (project.accent || project.brandProfile)) continue;
      avoid[avoidKey].push(design[key]);
      const next = compose(project, profile, ranked, seed, avoid);
      if (next[key] !== design[key]) {
        repeated.push(`С проектом «${prev.brand || prev.id}» совпадает ${label}`);
        actions.push(`Изменено — ${label}: ${describe(next[key])}`);
        design = next;
      }
    }
  }

  const arch = ARCHETYPES[design.primary];
  const type = TYPES[design.typeCharacter];
  const brand = project.brandProfile ? BRANDS[project.brandProfile] : null;
  // В отпечатке у фирменного проекта цвет — это бренд, а не случайное цветовое направление.
  let order = sectionOrder(project, profile, arch, s, design.sectionLayout, seed);
  const libraryUse = refs.length ? applyReferences(refs, design, order, project) : null;
  if (libraryUse) order = libraryUse.order;
  const manualOrder = applyManualOrder(order, project.passthrough?.sectionOrder);
  if (manualOrder) order = manualOrder;
  const hiddenSections = new Set(Array.isArray(project.passthrough?.hiddenSections) ? project.passthrough.hiddenSections : []);
  order = order.filter(id => !hiddenSections.has(id) && project.fieldStates?.[`sections.${id}`] !== 'hidden');
  const finalPrint = { ...fingerprintOf(design), sectionOrder: order.join('>'), ...(brand ? { colorDirection: `brand:${project.brandProfile}` } : {}) };
  const palette = brand ? buildBrandPalette(brand, { accent: project.accent }) : buildPalette(design.direction, seed, { accent: project.accent });
  const secondary = design.secondary ? ARCHETYPES[design.secondary] : null;
  const itemsVariant = profile.id === 'cafe' ? 'menu'
    : s.prices || s.itemImages ? 'product'
    : arch.items !== 'product' ? arch.items
    : secondary && secondary.items !== 'product' ? secondary.items : 'cards';
  const projectCommerce = commerceEnabled(project, profile.id);
  const itemsMechanic = chooseMechanic(project, design.primary, seed, projectCommerce);

  // ----- Design Brief (§2) -----
  const assumptions = [...project.assumptions];
  const hyp = (label, value) => { assumptions.push(`${label} — гипотеза: ${value}`); return value; };
  const audience = project.targetAudience || hyp('Аудитория', profile.audience);
  const primaryGoal = project.primaryGoal || (project.cta ? `${profile.goal} («${project.cta}»)` : hyp('Целевое действие', profile.goal));
  const brandCharacter = project.brandCharacter || project.visualDirection || hyp('Характер бренда', profile.tone);
  if (profile.id === 'generic') assumptions.push('Ниша не распознана по описанию — использован универсальный сервисный профиль');
  const constraints = [];
  if (!s.prices) constraints.push('Цены не указаны — блоки цен не выводятся и не выдумываются');
  if (!s.contacts) constraints.push('Контакты не указаны — адреса, телефоны и часы работы не выдумываются');
  if (!s.form) constraints.push('Приём заявок не настроен (formAction или e-mail) — форма не выводится');
  if (!s.heroImage && !s.gallery) constraints.push('Изображения не предоставлены — используется абстрактный графический мотив вместо фотографий');
  if (!s.advantages) constraints.push('Доказательства доверия не предоставлены — отзывы, сертификаты и гарантии не выдумываются');
  const cta = project.cta || profile.goal;

  const top = ranked.find(r => r.id === design.primary);
  const artDirection = artDirectionFor(project);
  const rationale = [
    `Ниша определена как «${profile.label}». Основное действие — ${primaryGoal.toLowerCase()}.`,
    artDirection ? `Применён сценарий «${artDirection.label}»: связаны шапка, композиция заголовка, кнопки, свет, фактура и переходы.` : '',
    project.architecture.mode === 'exact'
      ? `Архитектура ${arch.name} задана в проекте вручную: ${arch.summary}.`
      : `Выбрана архитектура ${arch.name}: ${arch.summary}. ${capitalize(profile.why)}.`,
    project.architecture.mode === 'family' ? `Выбор ограничен семейством «${project.architecture.family}», заданным в редакторе.` : '',
    project.tier === 'luxury' ? 'Класс «люкс»: редакционная подача, контрастная антиква, сдержанная палитра, контурные кнопки и много воздуха.' : '',
    project.tier === 'premium' ? 'Класс «премиум»: авторская типографика и спокойная палитра без перегруза.' : '',
    top && top.reasons.length ? `Сигналы контента: ${top.reasons.join('; ')}.` : '',
    secondary ? `Вспомогательная архитектура — ${secondary.name}: от неё взята подача блоков (${secondary.summary}).` : '',
    actions.length ? 'Композиция скорректирована антишаблонной проверкой — см. uniquenessCheck.' : '',
    libraryUse ? `Учтены профили библиотеки шаблонов (${refs.map(r => `«${r.name}»`).join(', ')}): взяты структурные и UX-решения, а композиция первого экрана, палитра и типографика — собственные.` : '',
  ].filter(Boolean).join(' ');

  const container = { compact: 1280, regular: 1200, airy: 1120 }[arch.rhythm];
  const [h1min, h1max] = arch.h1.map(v => Math.round(v * type.k * 100) / 100);
  // Гарнитуры: у бренда — его собственные, иначе — веб-пара характера типографики (если fonts: "web").
  // Пара выбирается из нескольких на характер (воспроизводимо по seed); владелец может закрепить её по шрифту заголовков.
  const pairs = WEB_FONT_PAIRS[design.typeCharacter] || [];
  const fontPair = !brand && project.fonts === 'web' && pairs.length
    ? Object.values(WEB_FONT_PAIRS).flat().find(p => p.display[0] === project.passthrough?.fontPair) || pick(stream(seed, 'font-pair'), pairs)
    : null;
  const web = brand ? [[brand.display, BRAND_FONT_WEIGHTS[brand.display]], [brand.body, BRAND_FONT_WEIGHTS[brand.body]]]
    : fontPair ? [fontPair.display, fontPair.body, ...(fontPair.accent ? [fontPair.accent] : [])] : null;
  const webFonts = web && project.fonts === 'web' ? uniq(web.map(([family]) => family)).map(family => ({ family, weights: web.find(w => w[0] === family)[1] })) : [];
  const fontStack = (family, stack) => (family ? `"${family}", ${stack}` : stack);

  const identity = conceptIdentity(design, project);
  // Анимация подбирается под характер бренда, класс, нишу и архитектуру; бюджет механик ограничен интенсивностью.
  const motionPlan = chooseMotion(project, { archetype: design.primary, motion: arch.motion, nicheId: profile.id, seed });
  // Направление графики (арт-дирекшен #111): задаёт стиль фото и заданий; ручной выбор владельца главнее.
  const graphicDirection = Object.hasOwn(GRAPHIC_DIRECTIONS, project.passthrough?.graphicDirection)
        ? { ...chooseGraphicDirection(project, { archetype: design.primary, seed }), ...(() => { const id = project.passthrough.graphicDirection, d = GRAPHIC_DIRECTIONS[id]; return { id, label: d.label, ru: d.ru, techniques: d.techniques, assetBrief: d.asset, rationale: 'Выбрано владельцем проекта' }; })() }
        : chooseGraphicDirection(project, { archetype: design.primary, seed });
  const cinematicLayers = chooseCinematicLayers(project, { palette, graphicDirection, motionPlan, seed });
  const signals = uniq(contextSignals(project).map(x => x.why).filter(Boolean));
  return {
    ...(libraryUse ? { libraryUse: { references: refs.map(r => ({ id: r.id, name: r.name, category: r.category, why: r.why })), applied: libraryUse.applied, divergence: libraryUse.divergence, patterns: libraryUse.patterns } } : {}),
    designBrief: {
      businessType: profile.label,
      product: project.mainOffer || project.title || project.niche,
      audience,
      primaryGoal,
      brandCharacter,
      trustProofs: project.advantages.map(a => a.title).filter(Boolean),
      contentPriority: profile.priority,
      constraints,
      assumptions,
      // Что учтено при выборе концепции: ниша, аудитория, класс, характер бренда, задача страницы, конкурентная среда.
      contextFactors: [
        `Ниша: ${profile.label}`,
        `Класс: ${{ standard: 'стандарт', premium: 'премиум', luxury: 'люкс' }[project.tier]}`,
        ...signals.map(capitalize),
        refs.length ? `Конкурентная среда: ${refs.length} ${refs.length === 1 ? 'профиль' : 'профиля'} из библиотеки шаблонов` : 'Конкурентная среда: в библиотеке шаблонов нет подходящих профилей — концепция построена только по нише и контенту',
      ],
    },
    designDNA: {
      conceptName: identity.name,
      conceptFormula: identity.formula,
      primaryArchetype: design.primary,
      secondaryArchetype: design.secondary,
      selectionRationale: rationale,
      colorDirection: brand
        ? `Фирменная палитра «${brand.name}»: ${brand.note}${project.accent ? ` Акцент переопределён в проекте: ${project.accent}.` : ''}`
        : `${capitalize(DIRECTIONS[design.direction].label)}${project.accent ? ` (акцент задан в проекте: ${project.accent})` : ''}`,
      typographyDirection: brand
        ? `Гарнитуры бренда: ${brand.display}${brand.body !== brand.display ? ' и ' + brand.body : ''}; иерархия — ${type.label}`
        : capitalize(type.label) + (web ? `: ${web[0][0]}${web[1][0] !== web[0][0] ? ' и ' + web[1][0] : ''} (Google Fonts)` : ''),
      imageDirection: capitalize(profile.image),
      motionDirection: motionPlan.label,
    },
    homepage: {
      heroComposition: arch.placements[design.placement],
      navigationPattern: NAV_LABELS[design.nav],
      sectionOrder: order,
      sections: [{ id: 'hero', role: ROLES.hero }, ...order.map(id => ({ id, role: ROLES[id] }))],
      primaryCTA: cta,
    },
    uniquenessCheck: {
      templateReuseDetected: unresolved,
      repeatedPatterns: repeated,
      differentiationActions: actions,
      comparedWith: near.map(n => ({ id: n.id, brand: n.brand || n.id, similarity: similarity(finalPrint, n.fingerprint) })),
      fingerprint: finalPrint,
    },
    visualSystem: {
      nicheId: profile.id, itemsLabel: profile.itemsLabel,
      archetype: design.primary, placement: design.placement, nav: design.nav,
      palette, direction: design.direction, sectionLayout: design.sectionLayout,
      sectionBackdrops: chooseSectionBackdrops(project, { sections: order, archetype: design.primary, nicheId: profile.id, seed }),
      typography: { id: design.typeCharacter, display: fontStack(web && web[0][0], type.display), body: fontStack(web && web[1][0], type.body), webFonts, weight: fontPair?.dw ?? type.weight, tracking: type.tracking, transform: type.transform, h1min, h1max, accent: fontPair?.accent ? fontStack(fontPair.accent[0], 'cursive') : '', pair: fontPair ? fontPair.display[0] + ' + ' + fontPair.body[0] : '' },
      shape: brand ? { id: design.shape, ...SHAPES[design.shape], ...brand.radius, label: `скругления бренда «${brand.name}»` } : { id: design.shape, ...SHAPES[design.shape] },
      brand: brand ? { id: project.brandProfile, name: brand.name, source: brand.source } : null,
      button: { id: design.button, label: BUTTONS[design.button] },
      layout: { container, rhythm: arch.rhythm },
      motion: motionPlan.mode, motionPlan, motif: design.motif,
      artDirection: artDirectionFor(project)
        ? { id: project.passthrough.artDirectionPreset, ...ART_DIRECTION_PRESETS[project.passthrough.artDirectionPreset] }
        : null,
      commerce: projectCommerce,
      textEffect: chooseTextEffect(project, { archetype: design.primary, intensity: motionPlan.intensity }, seed),
      // Направление графики (арт-дирекшен #111): задаёт стиль фото и заданий; ручной выбор владельца главнее.
      graphicDirection,
      // Фактура и свет страницы (D03): воплощают направление графики в CSS; ручной выбор владельца главнее.
      cinematicLayers,
      // Переходы между секциями: тип и настраиваемый градиент; ручные настройки владельца главнее.
      transition: chooseTransition(project, { cinematicLayers, archetype: design.primary, sectionLayout: design.sectionLayout, seed }),
      // Форма карточек и эффект появления блоков; ручной выбор владельца главнее.
      variety: chooseVariety(project, { shape: design.shape, archetype: design.primary, intensity: motionPlan.intensity, seed }),
      photoComposition: choosePhotoComposition(project, { archetype: design.primary, seed }),
      sectionCompositions: chooseSectionCompositions(project, { archetype: design.primary, seed }),
      // Эффекты карточек и первого экрана; ручной выбор владельца главнее, фотоэффекты — только при наличии фото.
      effects: chooseEffects(project, { archetype: design.primary, tier: project.tier, intensity: motionPlan.intensity, motionPlan, itemsMechanic, seed }),
      // Оформление заголовков, анимации текста и кнопок; ручной выбор владельца главнее.
      typography2: chooseTypography(project, { archetype: design.primary, typeCharacter: design.typeCharacter, intensity: motionPlan.intensity, seed }),
      forms: chooseForms(project, { shape: design.shape, motif: design.motif, archetype: design.primary }, seed),
      variants: { items: itemsVariant, itemsMechanic, advantages: arch.advantages, process: arch.process },
      seed,
    },
  };
}

const capitalize = s => (s ? s[0].toUpperCase() + s.slice(1) : s);

/**
 * Применяет профили библиотеки к уже выбранной концепции: переносит принципы (что работает в изученных сайтах)
 * и следит, чтобы итог не совпал ни с одним источником по композиции.
 */
function applyReferences(refs, design, baseOrder, project) {
  const applied = [], divergence = [];
  let order = [...baseOrder];
  // Принцип: блок, которым изученные сайты открывают страницу, поднимается на шаг выше.
  const votes = {};
  for (const r of refs) { const first = r.traits.sectionOrder.find(id => id !== 'contact'); if (first) votes[first] = (votes[first] || 0) + 1; }
  const fav = Object.entries(votes).sort((a, b) => b[1] - a[1])[0];
  if (fav) {
    const i = order.indexOf(fav[0]);
    if (i > 0) { order.splice(i, 1); order.splice(i - 1, 0, fav[0]); applied.push(`Блок «${SECTION_LABELS[fav[0]]}» поднят на шаг выше: в изученных сайтах он идёт сразу после первого экрана`); }
  }
  if (design.secondary && refs.some(r => r.traits.archetypes[0] === design.secondary)) {
    applied.push(`Подача блоков взята от архитектуры ${ARCHETYPES[design.secondary].name}, близкой изученным сайтам, — без переноса их первого экрана`);
  }
  const merged = key => uniq(refs.flatMap(r => r.patterns[key])).slice(0, 6);
  const patterns = { structure: merged('structure'), ux: merged('ux'), content: merged('content'), ideas: merged('ideas'), avoid: merged('avoid') };
  if (patterns.structure.length + patterns.ux.length + patterns.content.length) applied.push('Структурные, UX- и контентные решения источников переданы в ТЗ и промт как принципы для переосмысления');
  // Защита от копирования: порядок секций не должен совпасть с порядком источника.
  for (const r of refs) {
    const same = () => { const theirs = r.traits.sectionOrder.filter(id => order.includes(id)); return theirs.length >= 3 && theirs.join('>') === order.filter(id => theirs.includes(id)).join('>'); };
    if (!same()) continue;
    const movable = r.traits.sectionOrder.filter(id => order.includes(id) && id !== 'contact');
    if (movable.length >= 2) {
      const x = order.indexOf(movable[movable.length - 2]), y = order.indexOf(movable[movable.length - 1]);
      [order[x], order[y]] = [order[y], order[x]];
      divergence.push(`Порядок секций совпадал с источником «${r.name}» — блоки «${SECTION_LABELS[movable[movable.length - 2]]}» и «${SECTION_LABELS[movable[movable.length - 1]]}» переставлены`);
    }
    if (same()) divergence.push(`Порядок секций остался близок к источнику «${r.name}»: в проекте слишком мало блоков, чтобы его изменить`);
  }
  for (const r of refs) {
    const theirs = r.traits.archetypes[0];
    if (!theirs) continue;
    divergence.push(theirs !== design.primary
      ? `Первый экран не повторяет «${r.name}»: у источника он ближе к ${ARCHETYPES[theirs].name}, в проекте — ${ARCHETYPES[design.primary].name}`
      : project.architecture.mode === 'exact'
        ? `Архитектура ${ARCHETYPES[theirs].name} задана вручную и совпадает с источником «${r.name}» — отличаются расположение визуала, порядок секций, палитра и типографика`
        : `Архитектура ${ARCHETYPES[theirs].name} осталась самой уместной для ниши, хотя близка источнику «${r.name}», — отличаются расположение визуала, порядок секций, палитра и типографика`);
  }
  // Исключения источников — пожелание, а не гарантия: если у архитектуры и класса проекта не осталось других
  // вариантов, выбор возвращается к полному списку. Отчёт описывает фактический результат.
  const sameType = refs.filter(r => r.traits.typeCharacter && r.traits.typeCharacter === design.typeCharacter).map(r => `«${r.name}»`);
  const sameShape = refs.filter(r => r.traits.shape && r.traits.shape === design.shape).map(r => `«${r.name}»`);
  if (refs.some(r => r.traits.typeCharacter)) divergence.push(sameType.length
    ? `Характер типографики совпал с источником ${sameType.join(', ')}: для выбранной архитектуры и класса проекта других вариантов не осталось`
    : 'Характер типографики выбран иным, чем у источников');
  if (refs.some(r => r.traits.shape)) divergence.push(sameShape.length
    ? `Форма элементов совпала с источником ${sameShape.join(', ')}: для выбранной архитектуры и класса проекта других вариантов не осталось`
    : 'Форма элементов выбрана иной, чем у источников');
  divergence.push('Палитра строится по нише проекта, а не по источникам');
  return { order, applied, divergence, patterns };
}

/** Запись для реестра проектов: по ней сравниваются следующие генерации. */
export function registryEntry(input, concept) {
  const project = normalizeProject(input);
  return { id: project.id, brand: project.brand || project.niche || project.id, fingerprint: concept.uniquenessCheck.fingerprint };
}

/** Добавляет или заменяет запись проекта в реестре, сохраняя порядок генерации. */
export function upsertRegistry(registry, entry) {
  return [...registry.filter(e => e.id !== entry.id), entry];
}
