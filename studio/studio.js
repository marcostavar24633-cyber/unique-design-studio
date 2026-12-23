import {readPrimaryEditor,preparePrimaryEdit} from './primary-ai-editor.js';
import {generatePrimaryComposition,MAXIMUM_DESIGN_OPTIONS,summarizePrimaryBudget} from './primary-ai-generation.js';
import {createGenerationDiagnostics,renderGenerationDiagnostics,generationStageLabel} from './generation-diagnostics.js';
import {exportDepthStatus} from './export-depth.js';
import {SURFACE_DEPTH_MODES,resolveSurfaceDepth} from '../src/engine/site-depth.js';
import {compareDesigns} from './design-comparison.js';
import {mountSitePageManager} from './site-page-manager.js';
import {pageDraft,pageSession,projectFromPages} from './site-page-project.js';
import {generateMultipageSite} from '../src/engine/multipage-site.js';
import { createSiteZip } from '../src/engine/site-zip.js';
import { createSeoArtifacts } from '../src/engine/seo-artifacts.js';
import { demoFields } from './demo-fields.js';
import { compareDirections } from './ai-ranking.js';
import { directions } from './ai-directions.js';
import { changeContent, createDraftHistory } from './ai-draft.js';
import { createSpatialControls } from './ai-spatial-controls.js';
import { selectProjects, previewDocument } from './project-library.js';
import { setupWorkspace } from './workspace.js';
// Веб-студия: редактор проекта, живой предпросмотр, концепция, проверка и реестр проектов.
import { inspectLayout, correctTypography, improvesLayout, renderDraft, widths } from './ai-layout-review.js';
import { listProjectVersions, saveProjectVersion, getProjectVersion, deleteProjectVersion, compareProjectSnapshots } from './project-history.js';
import { flushPending as flushEmergencyBackup, scheduleEmergencyBackup, loadEmergencyBackup } from './project-storage.js';
import { STYLE_PRESETS } from '../src/style-presets.js';
import { ARCHETYPES, LEGACY_LABELS, LIBRARY_KEY, MECHANICS, MASKS, TEXT_EFFECTS, WEB_FONT_PAIRS, GRAPHIC_DIRECTIONS, ART_DIRECTION_PRESETS, NAV_LABELS, autopilot, buildConcept, buildSpec, fromAiLanding, buildPrompt, exportProject, generate, normalizeLibrary, normalizeProject, referencesFor, similarity, qualityReport, qualityStageStatus, fixAndRecheck, QUALITY_CATEGORIES, SEVERITY_LABELS, imageSlots, GALLERY_FRAMES, CASE_IMAGE_LIMIT, slotBrief, imageTaskPackage, applyApprovedDesignPatch, photoPrompt, loadPromptRegistry, activePrompt, reviewGeneratedContent, listVisualIdentityOptions, CINEMATIC_PRESETS, describeCinematicLayers, TRANSITION_LIMITS, describeTransition, CARD_SHAPES, REVEALS, BUTTONS, CARD_EFFECTS, HERO_EFFECTS, describeEffects, TYPE_STYLES, SECTION_LAYOUTS, TEXT_ANIMATIONS, BUTTON_ANIMATIONS, canvasFanPlacements } from '../src/engine/index.js';

function designFailureMessage(preview){
   const stages=new Map([['creative','Креативная концепция'],['ux','UX-архитектура'],['ui','UI-макет'],['ranking','Сравнение макетов'],['client-validation','Проверка ответа в студии'],['rendering','Отрисовка'],['transport','Связь с AI-сервером'],['cancelled','Проектирование']]);
   const reasons=new Map([['stage-response','Ответ этапа не прошёл проверку.'],['response-unavailable','Не получен пригодный ответ модели.'],['invalid-json','Ответ не соответствует формату JSON.'],['invalid-layout','Некорректные параметры или сетка макета.'],['content-mismatch','Контент или роль элемента не соответствует исходным данным.'],['architecture-mismatch','Макет не соответствует утверждённой структуре.'],['structural-review','Обнаружены критичные замечания к структуре.']]);
   const details=new Map([['ux-sections','число секций'],['ux-section-id','идентификаторы секций'],['ux-rationale','обоснование секций'],['ux-content-keys','формат ключей контента'],['ux-required-content','пропущен обязательный контент'],['ux-unknown-content','выдуманный ключ контента'],['ux-navigation','навигация'],['section-limit','число секций'],['section-metadata','описание или идентификатор секции'],['section-style','оформление секции'],['element-placement','расположение, роль или ключ элемента'],['element-object','формат элемента'],['element-role','роль элемента'],['element-content-key','ключ контента'],['element-geometry','координаты и размеры элемента'],['element-style','оформление элемента'],['grid-conflict','пересечение сетки или порядок на мобильном'],['contour-limit','лимит контуров']]);
   const stage=stages.get(preview.failureStage),reason=reasons.get(preview.failureKind);
   const codes=preview.failureDetails||[];
   const creativeCodes=new Map([['creative-concept','концепция'],['creative-audience','аудитория'],['creative-visualLanguage','визуальный язык'],['creative-typography','типографика'],['creative-colorStrategy','цветовая стратегия'],['creative-imagery','изображения'],['creative-motion','анимация'],['creative-goals','цели']]);
   const rejected=codes.filter(code=>creativeCodes.has(code)).map(code=>creativeCodes.get(code));
   const precise=codes.some(code=>['element-object','element-role','element-content-key','element-geometry'].includes(code));
   const issues=codes.filter(code=>!(precise&&code==='element-placement')).map(code=>details.get(code)).filter(Boolean);
   return [stage?'Этап: '+stage+'.':'',reason||'',issues.length?'Проверка: '+issues.join(', ')+'.':'',rejected.length?'Creative отклонил: '+rejected.join(', ')+'.':''].filter(Boolean).join(' ');
 }

const STORE = 'uds:studio:v1';
const PREVIEW_STORE = 'uds:design-preview:v1';
let pendingDesignPreview = null;
let storedDesignPreviewChecked = false;
let storedDesignPreviewAvailable = false;
let storedDesignPreviewProjectId = '';
const MAX_SOURCE_IMAGE_BYTES = 8 * 1024 * 1024;
const MAX_IMAGE_BYTES = 1024 * 1024;
const MAX_IMAGE_DATA = 3_800_000;
// Лимиты изображений за один запуск: 1 hero + до 6 услуг + 8 фото галереи + до 3 концептов кейсов = максимум 18.
const MAX_SERVICE_PHOTOS = 6;
// Сколько кадров генерировать одновременно: FLUX.2 klein тратит 10–15 с на кадр, поэтому по одному 15 кадров шли бы ~3 минуты.
// 3 параллельных запроса укладываются в лимит Worker на фото (IMAGE_LIMIT), а при 429 очередь ждёт Retry-After.
const IMAGE_CONCURRENCY = 3;
const sourcePhotoCounts = raw => {
  const gallery = [...new Set((Array.isArray(raw?.gallery) ? raw.gallery : []).map(item => typeof item === 'string' ? item : item?.src).filter(Boolean))];
  const all = new Set([raw?.images?.hero || raw?.heroImage, ...gallery].filter(Boolean));
  return { all: all.size, gallery: gallery.length };
};
const $ = sel => document.querySelector(sel);
const AI_USAGE_RANGE_KEY = 'uds:ai-usage-range';
const DEFAULT_AI_ENDPOINT = 'https://unique-design-studio-ai.marcostavar24633.workers.dev/api/generate-landing';
const getDefaultAiEndpoint = () => location.hostname === 'marcostavar24633-cyber.github.io' ? DEFAULT_AI_ENDPOINT : '';
let aiUsageLoading = false;
function renderContentQaReview(report) {
  const panel = $('#content-qa-review');
  const summary = $('#content-qa-summary');
  const list = $('#content-qa-findings');
  if (!panel || !summary || !list) return;
  list.replaceChildren();
  if (!report || !Array.isArray(report.findings)) {
    panel.hidden = true;
    summary.textContent = '';
    return;
  }
  panel.hidden = false;
  const status = report.status === 'passed' ? 'Проверка пройдена' : report.status === 'needs-work' ? 'Нужно заполнить обязательные поля' : 'Нужна редакторская проверка';
  summary.textContent = status + '. ' + report.summary + ' Оценка: ' + report.score + '/100. Замечаний: ' + report.findings.length + '.';
  for (const finding of report.findings) {
    const item = document.createElement('li');
    const severity = { high: 'Обязательно', medium: 'Проверить', low: 'Рекомендация', review: 'Сверить факт' }[finding.severity] || '';
    item.textContent = [severity, finding.field].filter(Boolean).join(' · ') + (severity || finding.field ? ': ' : '') + finding.message;
    list.append(item);
  }
}
function renderAiUsageStats(data, error = '') {
  const node = $('#ai-usage');
  if (!node) return;
  if (error) {
    node.title = 'Реальная статистика Cloudflare недоступна: ' + error;
    setDashStatus('neurons', 'off', 'Статистика недоступна');
    $('#ai-usage-count').textContent = '—';
    const details = $('#ai-usage-details');
    if (details) details.textContent = 'Ошибка подключения: ' + error;
    return;
  }
  if (!data) return;
  const hasNeurons = data.neurons !== null && data.neurons !== undefined && data.neurons !== '' && Number.isFinite(Number(data.neurons));
  if (!hasNeurons) {
    node.title = 'Cloudflare не вернул показатель Neurons для выбранного периода.';
    $('#ai-usage-count').textContent = '—';
    const details = $('#ai-usage-details');
    if (details) details.textContent = 'Neurons: нет данных';
    setDashStatus('neurons', 'off', 'Neurons: нет данных');
    return;
  }
  $('#ai-usage-count').textContent = Number(data.neurons).toLocaleString('ru-RU', { maximumFractionDigits: 2 });
  const neurons = Number(data.neurons);
  const metric = value => value == null || value === '' || !Number.isFinite(Number(value))
    ? 'нет данных' : Number(value).toLocaleString('ru-RU');
  const share = data.range === '24h' ? ' (' + Math.round(neurons / WORKERS_AI_FREE_NEURONS * 100) + '% от ~' + WORKERS_AI_FREE_NEURONS.toLocaleString('ru-RU') + ' бесплатных в сутки — ориентир по документации Cloudflare)' : '';
  setDashStatus('neurons', neurons > WORKERS_AI_FREE_NEURONS * 0.8 && data.range === '24h' ? 'warn' : 'ok', neurons.toLocaleString('ru-RU', { maximumFractionDigits: 0 }) + ' Neurons · ' + Number(data.requests || 0).toLocaleString('ru-RU') + ' запросов' + share);
  const details = $('#ai-usage-details');
  if (details) details.textContent = 'Запросы: ' + Number(data.requests).toLocaleString('ru-RU') + ' · Токены: ' +
    metric(data.totalTokens);
  node.title = 'Cloudflare AI · ' + data.range + ' · Токены. Вход: ' + metric(data.inputTokens) +
    '. Выход: ' + metric(data.outputTokens) +
    '. Neurons: ' + Number(data.neurons || 0).toLocaleString('ru-RU') +
    '. Данные аналитики могут поступать с задержкой.';
}
async function refreshAiUsage() {
  if (aiUsageLoading) return;
  let endpoint;
  try {
    endpoint = ($('#auto-endpoint')?.value || localStorage.getItem('uds:ai-endpoint') || getDefaultAiEndpoint()).trim();
  } catch {
    return renderAiUsageStats(null, 'хранилище настроек недоступно');
  }
  if (!endpoint) return renderAiUsageStats(null, 'не задан адрес AI-сервера');
  let usageUrl;
  try {
    const parsed = new URL(endpoint, location.href);
    if (!/\/api\/generate-landing\/?$/i.test(parsed.pathname)) throw new Error('неверный путь');
    parsed.pathname = parsed.pathname.replace(/\/api\/generate-landing\/?$/i, '/api/usage');
    usageUrl = parsed.toString();
  } catch { return renderAiUsageStats(null, 'неверный адрес AI-сервера'); }
  aiUsageLoading = true;
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 12_000);
  try {
    let range = $('#ai-usage-range')?.value || '24h';
    try { range = $('#ai-usage-range')?.value || localStorage.getItem(AI_USAGE_RANGE_KEY) || '24h'; } catch {}
    const response = await fetch(usageUrl + '?range=' + encodeURIComponent(range), {
      headers: { Accept: 'application/json' },
      cache: 'no-store',
      signal: controller.signal,
    });
    const payload = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(payload.error || 'HTTP ' + response.status);
    const hasNeurons = payload.neurons !== null && payload.neurons !== undefined && payload.neurons !== '';
    const hasRequests = payload.requests !== null && payload.requests !== undefined && payload.requests !== '';
    if (!hasNeurons) {
      renderAiUsageStats({ ...payload, range });
      return;
    }
    if (!hasRequests || !Number.isFinite(Number(payload.neurons)) || !Number.isFinite(Number(payload.requests))) {
      throw new Error('Cloudflare не вернул полную статистику Neurons и запросов');
    }
    renderAiUsageStats({ ...payload, range });
  } catch (error) {
    renderAiUsageStats(null, error.name === 'AbortError' ? 'тайм-аут: Worker не ответил за 12 секунд' : error.message);
  } finally {
    clearTimeout(timeout);
    aiUsageLoading = false;
  }
}
if ($('#ai-usage-range')) {
  try { $('#ai-usage-range').value = localStorage.getItem(AI_USAGE_RANGE_KEY) || '24h'; } catch {}
}
refreshAiUsage();
renderConnections();
$('#ai-usage-range')?.addEventListener('change', event => {
  try { localStorage.setItem(AI_USAGE_RANGE_KEY, event.target.value); } catch {}
  refreshAiUsage();
});
document.addEventListener('visibilitychange', () => {
  if (!document.hidden) refreshAiUsage();
});
setInterval(() => {
  if (!document.hidden) refreshAiUsage();
}, 60_000);
const MAX_IMAGE_EDGE = 1800;
const IMAGE_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/avif']);
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const EMPTY = { formatVersion: 2, brand: '', niche: '', architecture: 'auto', architectureMode: 'auto' };
let state = { raw: { ...EMPTY }, library: [] };
let result = null;
let syncPrimaryEditor=()=>{};
let pendingCanvasFrameScroll = null;
let canvasFrameScroll = { x: 0, y: 0 };
function readCanvasFrameScroll() {
  try {
    const view = $('#frame')?.contentWindow;
    if (view) return { x: Math.max(0, Number(view.scrollX) || 0), y: Math.max(0, Number(view.scrollY) || 0) };
  } catch {}
  return { ...canvasFrameScroll };
}
let projectHistoryRenderVersion = 0;
let aiDesignReview = null;
let aiDesignReviewLoading = false;
let lastRenderedRaw = null;
let dashboardQuery = '';
let userStartedProject = false;
// Задание AI Content Director: собирается при отрисовке вкладки «ТЗ и анализ» по текущему проекту,
// а вызывается из обработчика кнопок этой вкладки.
let contentPrompt = () => '';

let localSavedAt = 0;
// Quota limits writes, but a readable local snapshot can still be the newest.
function validSnapshot(saved) {
  if (!saved?.raw || typeof saved.raw !== 'object' || Array.isArray(saved.raw)) return false;
  try {
    if (Object.hasOwn(saved.raw,'sitePages')) pageSession(saved.raw);
    return true;
  } catch { return false; }
}
try {
  const saved = JSON.parse(localStorage.getItem(STORE) || 'null');
  if (validSnapshot(saved)) {
    state = { raw: saved.raw, library: Array.isArray(saved.library) ? saved.library : [], analysis: saved.analysis || null };
    localSavedAt = Number.isSafeInteger(saved._udsSavedAt) ? Math.max(0, saved._udsSavedAt) : 0;
  }
} catch { /* хранилище недоступно — попробуем восстановить IndexedDB */ }
// Если localStorage переполнен, изменения сохраняются в отдельной резервной базе IndexedDB.
let persistFailed = false;
let persistBackupFailed = false;
let persistRevision = 0;
let diagnosticSave = {status:'unknown'};
let lastPersistAt = 0;
let backupNoticeShown = false;
let persistIdleRequest = 0;
let persistTimeout = 0;
const PERSIST_PENDING = 'Основное хранилище заполнено. Выполняется резервное сохранение в IndexedDB; не закрывайте вкладку до подтверждения.';
const PERSIST_ERROR = 'Не удалось сохранить проект: основное и резервное хранилища недоступны. Скачайте JSON немедленно.';
function cancelScheduledPersist() {
  if (persistIdleRequest && 'cancelIdleCallback' in window) cancelIdleCallback(persistIdleRequest);
  if (persistTimeout) clearTimeout(persistTimeout);
  persistIdleRequest = persistTimeout = 0;
}
const persist = () => {
  cancelScheduledPersist();
  const savedAt = Math.max(Date.now(), localSavedAt + 1, lastPersistAt + 1);
  lastPersistAt = savedAt;
  const revision = ++persistRevision;
  try {
    localStorage.setItem(STORE, JSON.stringify({ ...state, _udsSavedAt: savedAt }));
    localSavedAt = savedAt;
    diagnosticSave = {status:'saved'};
    persistFailed = false;
    persistBackupFailed = false;
    return true;
  } catch {
    persistFailed = true;
    persistBackupFailed = false;
    backupNoticeShown = false;
    const write = scheduleEmergencyBackup(state, savedAt);
    const snapshot = diagnosticSave = {status:'pending'};
    snapshot.result = write.then(
      backup => backup.savedAt === savedAt ? 'backup' : 'unknown',
      () => 'failed'
    ).then(status => { snapshot.status = status; return status; });
    write.then(backup => {
      if (revision !== persistRevision) return;
      if (backup.savedAt !== savedAt) throw new Error('В IndexedDB уже есть более свежая копия');
      persistFailed = false;
      persistBackupFailed = false;
      if (!backupNoticeShown) {
        backupNoticeShown = true;
        toast('Основное хранилище заполнено. Изменения сохранены в резервной базе IndexedDB.');
      }
    }).catch(() => {
      if (revision !== persistRevision || savedAt < localSavedAt) return;
      persistFailed = true;
      persistBackupFailed = true;
      toast(PERSIST_ERROR);
    });
    return false;
  }
};
function schedulePersist() {
  cancelScheduledPersist();
  if ('requestIdleCallback' in window) persistIdleRequest = requestIdleCallback(() => { persistIdleRequest = 0; persist(); }, { timeout: 1200 });
  else persistTimeout = setTimeout(() => { persistTimeout = 0; persist(); }, 350);
}
function flushScheduledPersist() {
  // The form already updated state.raw, even if rendering is still debounced.
  if (timer || persistIdleRequest || persistTimeout) persist();
  flushEmergencyBackup();
}
function canReplaceCurrentProject() {
  flushScheduledPersist();
  return !persistFailed || window.confirm(
    (persistBackupFailed ? PERSIST_ERROR : PERSIST_PENDING) +
    '\nОткрыть другой проект с риском потерять текущие изменения?'
  );
}
window.addEventListener('beforeunload', event => {
  flushScheduledPersist();
  if (!persistFailed) return;
  event.preventDefault();
  event.returnValue = true;
});
window.addEventListener('pagehide', flushScheduledPersist);
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') flushScheduledPersist(); });
let emergencyRestorePromise;
function restoreEmergencyBackupIfNewer() {
  if (!emergencyRestorePromise) emergencyRestorePromise = (async () => {
    try {
      // A connection can abort during a navigation. Retry a failed read once.
      const backup = await loadEmergencyBackup().catch(() => loadEmergencyBackup());
      if (!backup || backup.savedAt <= localSavedAt || !validSnapshot(backup.state)) return false;
      state = {
        raw: backup.state.raw,
        library: Array.isArray(backup.state.library) ? backup.state.library : [],
        analysis: backup.state.analysis || null
      };
      localSavedAt = backup.savedAt;
      toast('Последняя резервная копия проекта восстановлена из IndexedDB.');
      return true;
    } catch {
      return false;
    }
  })();
  return emergencyRestorePromise;
}
// Похож ли объект на проект студии: пустой или чужой JSON не должен молча заменять текущую работу.
const looksLikeProject = raw => ['brand', 'niche', 'title', 'description'].some(k => typeof raw[k] === 'string' && raw[k].trim())
  || (Array.isArray(raw.services) && raw.services.length > 0);

// ---------- Журнал AI-операций ----------
// Каждый запрос студии к AI (тексты сайта, каждое фото): время, итог, длительность и токены, которые модель
// фактически вернула. Ничего не оценивается: нет usage в ответе — поле пустое. Хранится в этом браузере.
// Расход Neurons — отдельно, из аналитики Cloudflare: журнал и счётчик не складываются, двойного учёта нет.
const AI_JOURNAL_KEY = 'uds:ai-journal:v1';
// Бесплатный суточный объём Workers AI по документации Cloudflare. API лимит не сообщает — это ориентир.
const WORKERS_AI_FREE_NEURONS = 10000;
function aiJournal() { try { const list = JSON.parse(localStorage.getItem(AI_JOURNAL_KEY) || '[]'); return Array.isArray(list) ? list : []; } catch { return []; } }
function logAi(entry) {
  try {
    const list = aiJournal();
    list.unshift({ at: new Date().toISOString(), ...entry });
    localStorage.setItem(AI_JOURNAL_KEY, JSON.stringify(list.slice(0, 100)));
  } catch { /* хранилище недоступно — журнал не ведётся */ }
  renderAiJournal();
}
// ---------- Расход AI: до сброса лимита и за текущую сессию ----------
// Сессия — с открытия студии в этой вкладке (sessionStorage). Её расход — по журналу: токены, которые вернула модель.
// «До сброса» — Neurons с 00:00 UTC из аналитики Cloudflare: в это время сбрасывается суточный бесплатный объём.
const SESSION_KEY = 'uds:session-start';
const sessionStart = (() => { try { let v = sessionStorage.getItem(SESSION_KEY); if (!v) { v = new Date().toISOString(); sessionStorage.setItem(SESSION_KEY, v); } return v; } catch { return new Date().toISOString(); } })();
let aiToday = null; // ответ /api/usage?range=today или { error }
function untilReset(now = new Date()) {
  // Cloudflare Workers AI daily allowance resets at 00:00 UTC; in Asia/Baku this is 04:00.
  const next = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1);
  const min = Math.max(0, Math.ceil((next - now.getTime()) / 60000));
  return { hours: Math.floor(min / 60), minutes: min % 60, at: new Date(next) };
}
const bakuTime = date => new Intl.DateTimeFormat('ru-RU', {
  timeZone: 'Asia/Baku', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
}).format(date);
const bakuDate = date => new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Baku', year: 'numeric', month: '2-digit', day: '2-digit',
}).format(date);
function renderAiBudget() {
  const box = $('#dash-ai-budget'); if (!box) return;
  const journal = aiJournal();
  const session = journal.filter(e => e.at >= sessionStart);
  const sTokens = session.reduce((sum, e) => sum + (Number(e.tokens) || 0), 0);
  const bakuToday = bakuDate(new Date());
  const daily = journal.filter(e => bakuDate(new Date(e.at)) === bakuToday);
  const dTokens = daily.reduce((sum, e) => sum + (Number(e.tokens) || 0), 0);
  const r = untilReset();
  const resetAt = bakuTime(r.at);
  const sessionAt = bakuTime(new Date(sessionStart));
  let today;
  if (aiToday && !aiToday.error && aiToday.neurons !== null && aiToday.neurons !== undefined && aiToday.neurons !== '' && Number.isFinite(Number(aiToday.neurons))) {
    const n = Number(aiToday.neurons), pct = Math.min(100, Math.round(n / WORKERS_AI_FREE_NEURONS * 100));
    const alert = pct >= 100
      ? { level: 'err', text: 'Бесплатная квота исчерпана по данным аналитики. Если AI-шлюз подключён, тексты пишет бесплатный резерв (Groq), фото недоступны до 00:00 UTC; платный резервный провайдер отключён.' }
      : pct >= 85
        ? { level: 'err', text: 'Израсходовано не менее 85% ориентировочного бесплатного объёма. Сократите генерации до суточного сброса.' }
        : pct >= 70
          ? { level: 'warn', text: 'Израсходовано не менее 70% ориентировочного бесплатного объёма. Следите за расходом.' }
          : null;
    today = '<div class="dash-meter" data-level="' + (pct >= 85 ? 'err' : pct >= 70 ? 'warn' : 'ok') + '" role="meter" aria-valuemin="0" aria-valuemax="100" aria-valuenow="' + pct + '" aria-label="Расход Neurons Cloudflare с 00:00 UTC"><span style="width:' + Math.max(2, pct) + '%"></span></div>' +
      '<p class="dash-meter-note"><b>Cloudflare с 00:00 UTC:</b> ' + n.toLocaleString('ru-RU', { maximumFractionDigits: 0 }) + ' из ~' + WORKERS_AI_FREE_NEURONS.toLocaleString('ru-RU') + ' Neurons (' + pct + '%), ' + Number(aiToday.requests || 0).toLocaleString('ru-RU') + ' запросов. Остаток ~' + Math.max(0, WORKERS_AI_FREE_NEURONS - n).toLocaleString('ru-RU', { maximumFractionDigits: 0 }) + '.</p>' +
      (alert ? '<p class="dash-meter-note" data-ai-budget-alert="' + alert.level + '" role="status" aria-live="polite"><b>Предупреждение:</b> ' + alert.text + '</p>' : '');
  } else {
    today = '<p class="dash-meter-note"><b>До сброса:</b> ' + esc(aiToday?.error ? 'нет данных — ' + aiToday.error : aiToday ? 'нет данных — Cloudflare не вернул показатель Neurons' : 'загружаем данные Cloudflare…') + '</p>';
  }
  box.innerHTML = today +
    '<div class="dash-ai-periods">' +
      '<p class="dash-meter-note"><b>За сессию</b> (эта вкладка, с ' + esc(sessionAt) + '): ' + session.length + ' операций · ' + sTokens.toLocaleString('ru-RU') + ' токенов.</p>' +
      '<p class="dash-meter-note"><b>За сегодня</b> (журнал, Asia/Baku): ' + daily.length + ' операций · ' + dTokens.toLocaleString('ru-RU') + ' токенов.</p>' +
      '<p class="dash-meter-note"><b>До сброса Cloudflare:</b> ' + r.hours + ' ч ' + r.minutes + ' мин — в ' + esc(resetAt) + ' по Asia/Baku (00:00 UTC).</p>' +
    '</div>' +
    '<p class="dash-meter-note">Токены считаются по фактическим данным, которые вернула модель, и хранятся в журнале этого браузера. Neurons берутся отдельно из Cloudflare Analytics; ориентир ~' + WORKERS_AI_FREE_NEURONS.toLocaleString('ru-RU') + ' не является гарантированным лимитом аккаунта.</p>';
}
async function refreshAiToday() {
  let endpoint;
  try {
    endpoint = (localStorage.getItem('uds:ai-endpoint') || getDefaultAiEndpoint()).trim();
  } catch {
    aiToday = { error: 'хранилище настроек недоступно' };
    return renderAiBudget();
  }
  if (!endpoint) { aiToday = { error: 'AI-сервер не задан' }; return renderAiBudget(); }
  try {
    const u = new URL(endpoint, location.href); u.pathname = u.pathname.replace(/\/api\/generate-landing\/?$/i, '/api/usage'); u.search = '?range=today';
    const res = await fetch(u.href, { headers: { Accept: 'application/json' }, cache: 'no-store' });
    const body = await res.json().catch(() => ({}));
    aiToday = res.ok ? body : { error: res.status === 400 ? 'Worker не обновлён (нужна публикация)' : body.error || 'HTTP ' + res.status };
  } catch (error) { aiToday = { error: error.message }; }
  renderAiBudget();
}
document.addEventListener('click', event => {
  if (event.target.closest('[data-ai-quota-recheck]')) refreshAiToday();
});
// Каким путём прошёл AI-запрос: через Universal AI Gateway (и кто ответил) или напрямую в Workers AI.
const PROVIDER_NAMES = { cloudflare: 'Cloudflare', groq: 'Groq', gemini: 'Gemini', openrouter: 'OpenRouter', cerebras: 'Cerebras', mistral: 'Mistral', nvidia: 'NVIDIA' };
function routeLabel(entry) {
  if (entry.route === 'gateway') return entry.provider && entry.provider !== 'cloudflare' ? 'шлюз → резерв ' + (PROVIDER_NAMES[entry.provider] || entry.provider) : 'через шлюз';
  if (entry.route === 'direct') return entry.provider ? 'напрямую · ' + (PROVIDER_NAMES[entry.provider] || entry.provider) : 'напрямую';
  return '';
}
function renderAiJournal() {
  renderAiBudget();
  const box = $('#dash-ai-journal'); if (!box) return;
  const list = aiJournal();
  const today = bakuDate(new Date());
  const todays = list.filter(e => bakuDate(new Date(e.at)) === today);
  const tokens = todays.reduce((sum, e) => sum + (Number(e.tokens) || 0), 0);
  const errors = todays.filter(e => e.status !== 'ok').length;
  const time = iso => new Date(iso).toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' });
  const row = e => '<li data-status="' + (e.status === 'ok' ? 'ok' : 'err') + '"><span>' + time(e.at) + '</span><b>' + esc(e.label) + '</b><small>' +
    esc([e.status === 'ok' ? 'готово' : 'ошибка: ' + (e.error || ''), routeLabel(e), e.ms ? (e.ms / 1000).toFixed(1) + ' с' : '', e.tokens != null ? Number(e.tokens).toLocaleString('ru-RU') + ' ток.' : e.kind === 'image' ? 'токены: нет в ответе' : ''].filter(Boolean).join(' · ')) + '</small></li>';
  box.innerHTML = list.length
    ? '<p class="dash-meter-note">Сегодня: ' + todays.length + ' запросов' + (tokens ? ', ' + tokens.toLocaleString('ru-RU') + ' токенов' : '') + (errors ? ', ошибок: ' + errors : '') + '</p><ol class="dash-journal">' + list.slice(0, 6).map(row).join('') + '</ol>' +
      (list.length > 6 ? '<details class="dash-journal-more"><summary>Все записи (' + list.length + ')</summary><ol class="dash-journal">' + list.slice(6).map(row).join('') + '</ol></details>' : '') +
      '<button type="button" class="dash-journal-clear" data-journal-clear>Очистить журнал</button>'
    : '<p class="dash-meter-note">Запросов к AI ещё не было. Здесь появятся генерации текстов и фото с итогом, временем и токенами.</p>';
}

renderAiJournal();
const generationTracker=createGenerationDiagnostics({storage:(()=>{try{return localStorage;}catch{return null;}})()});
const renderGenerationPanels=()=>{
  renderGenerationDiagnostics($('#dash-generation-diagnostics'),generationTracker);
  renderGenerationDiagnostics($('#auto-generation-diagnostics'),generationTracker);
};
generationTracker.onChange(renderGenerationPanels);
renderGenerationPanels();
setInterval(()=>{
  if(!document.hidden&&generationTracker.current()){
    for(const host of [$('#dash-generation-diagnostics'),$('#auto-generation-diagnostics')]){
      if(!host)continue;
      const note=host.querySelector('p');
      const current=generationTracker.current();
      if(note&&current)note.textContent='Текущая операция: '+generationStageLabel(current.events.at(-1)?.stage||'design')+' · '+(current.durationMs/1000).toFixed(1)+' с'+(generationTracker.historySaved?'':' · история не сохранена');
    }
  }
},1000);
document.addEventListener('click',async event=>{
  const button=event.target.closest('[data-generation-report]');
  if(!button)return;
  const report=generationTracker.safeReport(button.dataset.generationReport);
  if(!report)return;
  try{
    if(!navigator.clipboard?.writeText)throw new Error('Clipboard unavailable');
    await navigator.clipboard.writeText(report);
    toast('Безопасный диагностический отчёт скопирован.');
  }catch{
    download('uds-generation-diagnostics.json',report,'application/json');
    toast('Буфер обмена недоступен. Скачан безопасный отчёт без данных проекта.');
  }
});
refreshAiToday();
setInterval(() => { if (!document.hidden) refreshAiToday(); else renderAiBudget(); }, 60_000);
// ---------- Главная панель ----------
// Состояние подключений в правой колонке: ok — работает, warn — требует внимания, off — не подключено.
function setDashStatus(key, level, text) {
  const item = document.querySelector('#dash-status [data-status="' + key + '"]');
  if (!item) return;
  item.dataset.level = level;
  item.querySelector('small').textContent = text;
}
// Палитра и архитектура проекта для карточки: концепция без реестра и без рендера HTML.
const conceptCache = new Map();
function projectLook(raw) {
  const key = JSON.stringify(raw);
  if (!conceptCache.has(key)) {
    try {
      const vs = buildConcept(raw, { registry: [] }).visualSystem;
      conceptCache.set(key, { palette: vs.palette, archetype: ARCHETYPES[vs.archetype]?.name || vs.archetype });
    } catch { conceptCache.set(key, null); }
    if (conceptCache.size > 60) conceptCache.delete(conceptCache.keys().next().value);
  }
  return conceptCache.get(key);
}
const swatches = look => look ? '<span class="dash-swatches" aria-hidden="true">' + ['bg', 'surface', 'accent', 'text'].map(k => '<i style="background:' + esc(look.palette[k] || '#333') + '"></i>').join('') + '</span>' : '';
function projectCard(item) {
  const p = normalizeProject(item.raw), name = p.brand || p.niche || 'Без названия', look = projectLook(item.raw);
  const image = p.images?.hero || p.gallery?.[0]?.src || '';
  const accent = look?.palette.accent || '#c9a45e', bg = look?.palette.bg || '#15171b', text = look?.palette.text || '#f2f4fa';
  const cover = image
    ? '<img src="' + esc(image) + '" alt="">'
    : '<span class="dash-cover-type" style="color:' + esc(text) + '">' + esc(name.slice(0, 1).toUpperCase()) + '</span>';
  const favorite = '<button type="button" class="library-star" data-star="' + item.index + '" aria-label="Избранное — ' + esc(name) + '" aria-pressed="' + Boolean(item.favorite) + '">' + (item.favorite ? '★' : '☆') + '</button>';
  const preview = '<button type="button" data-peek="' + item.index + '">Просмотр</button>';
  const action = '<button type="button" data-open-project="' + item.index + '">Открыть</button>';
  return '<article class="dash-project-card"><div class="dash-project-image" style="background:linear-gradient(135deg,' + esc(bg) + ',' + esc(bg) + ' 55%,' + esc(accent) + ')">' + cover + swatches(look) + '</div>' + favorite +
    '<div class="dash-project-info"><b>' + esc(name) + '</b><small>' + esc(p.niche || 'Коммерческий сайт') + '</small>' +
    (look ? '<small class="dash-arch">' + esc(look.archetype) + '</small>' : '') + '<div class="library-actions">' + preview + action + '</div></div></article>';
}
// Карточка «Продолжить работу»: текущий проект рабочей области, если он не пустой.
function renderContinue() {
  const box = $('#dash-continue'); if (!box) return;
  const p = result?.project;
  if (!p || (!p.brand && !p.niche)) { box.hidden = true; box.innerHTML = ''; return; }
  const audit = result.audit, vs = result.concept.visualSystem;
  const arch = ARCHETYPES[vs.archetype]?.name || vs.archetype;
  const status = audit.ok
    ? (audit.warnings.length ? '<span class="dash-badge dash-badge--warn">Предупреждений: ' + audit.warnings.length + '</span>' : '<span class="dash-badge dash-badge--ok">Проверка пройдена</span>')
    : '<span class="dash-badge dash-badge--err">Ошибок: ' + audit.errors.length + '</span>';
  const inLibrary = state.library.some(item => item?.entry?.id === result.entry.id);
  box.hidden = false;
  box.innerHTML = '<div class="dash-continue-look" style="background:linear-gradient(135deg,' + esc(vs.palette.bg) + ' 0 55%,' + esc(vs.palette.accent) + ')">' + swatches({ palette: vs.palette }) + '</div>' +
    '<div class="dash-continue-copy"><small>Продолжить работу</small><h2>' + esc(p.brand || p.niche) + '</h2><p>' + esc(p.niche || '') + ' · ' + esc(arch) + '</p><div class="dash-badges">' + status +
    (inLibrary ? '' : '<span class="dash-badge">Не сохранён в реестр</span>') + '</div></div>' +
    '<div class="dash-continue-actions"><button type="button" class="dash-primary" data-dash="editor">Открыть редактор</button><button type="button" data-dash="qa">Проверка и выпуск</button><button type="button" data-continue="download">Скачать HTML</button></div>';
}
// Локальное хранилище ограничено отдельно; общий лимит origin может быть больше за счёт IndexedDB.
let storageEstimateRevision = 0;
function renderStorage() {
  const meter = $('#dash-storage'); if (!meter) return;
  let bytes = 0;
  try { for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); bytes += (k.length + (localStorage.getItem(k) || '').length) * 2; } } catch { /* хранилище недоступно */ }
  const LOCAL_LIMIT = 5 * 1024 * 1024, localPct = Math.min(100, Math.round(bytes / LOCAL_LIMIT * 100));
  const note = $('#dash-storage-note');
  const update = (used, quota) => {
    const pct = quota > 0 ? Math.min(100, Math.round(used / quota * 100)) : localPct;
    const level = Math.max(localPct, pct);
    meter.setAttribute('aria-valuenow', String(pct));
    meter.dataset.level = level >= 85 ? 'err' : level >= 65 ? 'warn' : 'ok';
    meter.querySelector('span').style.width = Math.max(2, pct) + '%';
    const mb = value => (value / 1024 / 1024).toLocaleString('ru-RU', { maximumFractionDigits: 1 });
    const local = 'localStorage: ' + mb(bytes) + ' из ~5 МБ (' + localPct + '%)';
    const origin = quota > 0 ? 'Весь сайт в браузере: ' + mb(used) + ' из ' + mb(quota) + ' МБ (' + pct + '%).' : '';
    note.textContent = local + (origin ? '. ' + origin : '.') + (level >= 65
      ? ' Экспортируйте важные проекты. Лимит localStorage отдельно не увеличивается; изображения лучше хранить в IndexedDB.'
      : ' Данные браузера локальны; используйте «Экспорт JSON» для резервной копии.');
  };
  update(bytes, LOCAL_LIMIT);
  const revision = ++storageEstimateRevision;
  try {
    if (navigator.storage?.estimate) navigator.storage.estimate().then(result => {
      if (revision !== storageEstimateRevision) return;
      update(Number(result.usage) || bytes, Number(result.quota) || LOCAL_LIMIT);
    }).catch(() => {});
  } catch { /* оценка квоты не поддерживается */ }
}
// Подключения: проверяем /health серверов, адреса которых заданы в этом браузере.
async function pingHealth(endpoint) {
  let url; try { url = new URL(endpoint); } catch { return false; }
  url.pathname = '/health'; url.search = '';
  const controller = new AbortController(); const timer = setTimeout(() => controller.abort(), 6000);
  try { const res = await fetch(url.href, { signal: controller.signal, cache: 'no-store' }); return res.ok; } catch { return false; } finally { clearTimeout(timer); }
}
// Состояние AI-шлюза — через /api/diagnostics AI Worker (шлюз отдаёт квоту, не тратя её).
async function refreshGatewayStatus(endpoint) {
  if (!endpoint) return setDashStatus('gateway', 'off', 'AI-сервер не задан');
  let url; try { url = new URL(endpoint, location.href); } catch { return setDashStatus('gateway', 'off', 'Некорректный адрес AI-сервера'); }
  url.pathname = url.pathname.replace(/\/api\/generate-landing\/?$/i, '/api/diagnostics'); url.search = '';
  try {
    const res = await fetch(url.href, { headers: { Accept: 'application/json' }, cache: 'no-store' });
    const body = await res.json().catch(() => ({}));
    const gateway = body.gateway;
    if (!res.ok || !gateway) return setDashStatus('gateway', 'off', 'Статус недоступен' + (res.ok ? ' — Worker не обновлён' : ''));
    if (!gateway.configured) return setDashStatus('gateway', 'off', 'Не подключён — запросы идут напрямую в Workers AI');
    if (!gateway.ok) return setDashStatus('gateway', 'warn', 'Шлюз не ответил — запросы идут напрямую в Workers AI');
    const parts = ['Подключён'];
    const quota = gateway.quota;
    if (quota && quota.limit) parts.push('осталось ' + quota.remaining.toLocaleString('ru-RU') + ' из ' + quota.limit.toLocaleString('ru-RU') + (quota.resetAt ? ' до ' + bakuTime(new Date(quota.resetAt)) : ''));
    parts.push(gateway.fallback?.length ? 'резерв: ' + gateway.fallback.map(name => PROVIDER_NAMES[name] || name).join(', ') : 'без резерва');
    const low = quota && quota.limit && quota.remaining < quota.limit * 0.1;
    setDashStatus('gateway', low ? 'warn' : 'ok', parts.join(' · '));
  } catch {
    setDashStatus('gateway', 'off', 'Статус недоступен');
  }
}
function renderConnections() {
  let ai = '', analyzer = '';
  try { ai = (localStorage.getItem('uds:ai-endpoint') || getDefaultAiEndpoint()).trim(); analyzer = localStorage.getItem('uds:analyzer-endpoint') || ''; } catch { /* нет хранилища */ }
  const mode = $('#qs-mode');
  if (!ai) {
    setDashStatus('ai', 'off', 'Сервер не задан — работает локальный автопилот');
    if (mode) mode.textContent = 'Опишите бизнес. Локальный автопилот соберёт сайт без подключения к AI.';
  } else pingHealth(ai).then(ok => {
    setDashStatus('ai', ok ? 'ok' : 'warn', ok ? 'Cloudflare Workers AI подключён' : 'Сервер не ответил — будет локальный автопилот');
    if (mode) mode.textContent = ok ? 'Опишите бизнес. AI подготовит структуру, тексты и дизайн.' : 'AI-сервер сейчас не отвечает: сайт соберёт локальный автопилот.';
  });
  refreshGatewayStatus(ai);
  if (!analyzer) setDashStatus('analyzer', 'off', 'Не подключён — настройка в «Анализ сайтов и шаблоны»');
  else pingHealth(analyzer).then(ok => setDashStatus('analyzer', ok ? 'ok' : 'warn', ok ? 'Анализатор-сервер отвечает' : 'Анализатор-сервер не ответил'));
}
function renderDashboard() {
  const root = $('#dash-projects'); if (!root) return;
  const saved = state.library;
  const starred = $('#library-stars').getAttribute('aria-pressed') === 'true';
  const shown = selectProjects(saved, dashboardQuery, starred, $('#library-order').value);
  $('#library-tools').hidden = !saved.length;
  $('#library-stars span').textContent = saved.filter(item => item.favorite).length;
  $('#library-count').textContent = shown.length === saved.length ? '' : 'Найдено ' + shown.length + ' из ' + saved.length;
  $('#dash-project-count').textContent = String(saved.length);
  const empty = dashboardQuery.trim() ? '<b>Ничего не найдено</b><p>Измените запрос или сбросьте фильтр.</p>'
    : starred && saved.length ? '<b>В избранном пока нет проектов</b><p>Нажмите звезду на обложке проекта.</p>'
    : '<b>Пока нет сохранённых проектов</b><p>Нажмите «В реестр» в редакторе, чтобы сайт появился здесь.</p>';
  root.innerHTML = shown.length ? shown.map(projectCard).join('') : '<div class="dash-empty">' + empty + '</div>';
  renderContinue();
  renderStorage();
}
// ---------- Вкладки панели: AI-генерация, свои настройки, редактор ----------
// Одна вкладка на экране вместо длинной прокрутки. Выбор запоминается в этом браузере.
const PANEL_BLOCKS = ['ai', 'own', 'editor'];
const PANEL_BLOCK_KEY = 'uds:panel-block';
function showPanelBlock(name, { focus = false } = {}) {
  if (!PANEL_BLOCKS.includes(name)) name = 'ai';
  for (const block of PANEL_BLOCKS) {
    const tab = $('#ptab-' + block), panel = $('#pblock-' + block), active = block === name;
    if (tab) { tab.setAttribute('aria-selected', String(active)); tab.tabIndex = active ? 0 : -1; }
    if (panel) panel.hidden = !active;
  }
  // Секция автопилота содержит формы первых двух вкладок; в редакторе она не нужна.
  const auto = $('.panel .auto'); if (auto) auto.hidden = name === 'editor';
  try { localStorage.setItem(PANEL_BLOCK_KEY, name); } catch { /* хранилище недоступно */ }
  if (focus) $('#ptab-' + name)?.focus();
  $('.panel')?.scrollTo?.({ top: 0 });
}
$('.panel-tabs')?.addEventListener('click', e => {
  const tab = e.target.closest('[role="tab"]'); if (tab) showPanelBlock(tab.id.replace('ptab-', ''));
});
$('.panel-tabs')?.addEventListener('keydown', e => {
  if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(e.key)) return;
  const current = PANEL_BLOCKS.findIndex(block => $('#ptab-' + block)?.getAttribute('aria-selected') === 'true');
  const next = e.key === 'Home' ? 0 : e.key === 'End' ? PANEL_BLOCKS.length - 1 : (current + (e.key === 'ArrowRight' ? 1 : -1) + PANEL_BLOCKS.length) % PANEL_BLOCKS.length;
  e.preventDefault();
  showPanelBlock(PANEL_BLOCKS[next], { focus: true });
});
showPanelBlock((() => { try { return localStorage.getItem(PANEL_BLOCK_KEY) || 'ai'; } catch { return 'ai'; } })());

function openWorkspace(section = 'create') {
  document.body.classList.remove('dashboard-mode');
  document.querySelectorAll('.dash-nav [data-dash]').forEach(button => button.classList.toggle('is-active', button.dataset.dash === section));
  if (section === 'create') showPanelBlock('ai');
  if (section === 'editor' || section === 'settings') showPanelBlock('editor');
  if (section === 'create' || section === 'editor' || section === 'director') { selectTab($('#tab-preview')); if (section === 'create') $('#auto-niche')?.focus(); }
  if (section === 'settings') {
    selectTab($('#tab-preview'));
    // «Настройки» ведут к существующим полям проекта, а не в пустой раздел.
    if (document.body.classList.contains('workspace-settings-collapsed')) {
      document.body.classList.remove('workspace-settings-collapsed');
      const toggle = $('#toggle-settings');
      if (toggle) { toggle.setAttribute('aria-expanded', 'true'); toggle.textContent = 'Скрыть настройки'; }
    }
    const firstGroup = $('#form .group');
    if (firstGroup) firstGroup.open = true;
    $('.panel')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }
  if (section === 'visual' || section === 'motion') selectTab($('#tab-concept'));
  if (section === 'seo') selectTab($('#tab-spec'));
  if (section === 'qa') selectTab($('#tab-production'));
  if (section === 'projects') selectTab($('#tab-registry'));

}
function showDashboardSection(section) {
  const projects = section === 'projects';
  dashboardQuery = '';
  $('#library-stars').setAttribute('aria-pressed', 'false');
  $('#dash-search').value = '';
  $('#dashboard').classList.toggle('ws-library', projects);
  $('#workspace-title').textContent = projects ? 'Проекты' : 'Главная';
  document.querySelectorAll('.dash-nav [data-dash]').forEach(button => button.classList.toggle('is-active',button.dataset.dash === section));
  $('.dash-main').scrollTop = 0;
  window.scrollTo(0,0);
  renderDashboard();
}
function openSavedProject(index) {
  const item = state.library[index];
  if (!item || !canReplaceCurrentProject()) return;
  state.analysis = item.analysis ? { projectId: item.raw.id, data: item.analysis } : null;
  load(item.raw, 'Проект открыт из главной панели');
  openWorkspace('editor');
}
setupWorkspace({
  projects: () => state.library,
  openProject: openSavedProject,
  section: () => {
    $('.dash-sidebar').classList.remove('is-menu-open');
    $('#dash-menu-toggle').setAttribute('aria-expanded','false');
  },
  importFile: () => $('#file').click()
});
$('#dashboard-back')?.addEventListener('click', () => {
  document.body.classList.add('dashboard-mode');
  showDashboardSection('home');
  renderConnections();
  $('#ws-find').focus({preventScroll:true});
});
$('#library-order').addEventListener('change', renderDashboard);
$('#library-stars').addEventListener('click', event => {
  const button = event.currentTarget;
  button.setAttribute('aria-pressed', String(button.getAttribute('aria-pressed') !== 'true'));
  renderDashboard();
});
const savedPreview = $('#library-preview');
const savedFrame = savedPreview.querySelector('iframe');
let previewItem = null;
$('#library-close').onclick = () => savedPreview.close();
savedPreview.addEventListener('close', () => {
  savedFrame.removeAttribute('srcdoc');
  previewItem = null;
});
$('#library-phone').onclick = event => {
  const narrow = savedPreview.classList.toggle('phone-width');
  event.currentTarget.setAttribute('aria-pressed', String(narrow));
};
$('#library-edit').onclick = () => {
  const index = state.library.indexOf(previewItem);
  savedPreview.close();
  if (index >= 0) openSavedProject(index);
};
$('#library-json').onclick = () => {
  if (!previewItem) return;
  const {raw, analysis} = previewItem;
  const data = {...raw, __udsAnalysis:analysis ? {data:analysis} : null};
  download(raw.id + '.json', JSON.stringify(data,null,2) + '\n', 'application/json');
};
$('#dashboard')?.addEventListener('click', async e => {
  const star = e.target.closest('[data-star]');
  if (star) {
    const item = state.library[Number(star.dataset.star)];
    if (!item) return;
    item.favorite = !item.favorite;
    persist();
    renderDashboard();
    (document.querySelector('[data-star="' + star.dataset.star + '"]') || $('#library-stars')).focus({preventScroll:true});
    return;
  }
  const peek = e.target.closest('[data-peek]');
  if (peek) {
    const index = Number(peek.dataset.peek);
    const item = state.library[index];
    if (!item) return;
    try {
      const site = generate(item.raw, {registry: registry().slice(0,index)});
      savedFrame.srcdoc = previewDocument(site.html);
      $('#library-title').textContent = site.project.brand || site.project.niche;
      previewItem = item;
      savedPreview.showModal();
    } catch { toast('Не удалось подготовить просмотр проекта.'); }
    return;
  }
  const menuToggle = e.target.closest('#dash-menu-toggle');
  if (menuToggle) {
    const sidebar = menuToggle.closest('.dash-sidebar');
    const expanded = sidebar.classList.toggle('is-menu-open');
    menuToggle.setAttribute('aria-expanded', String(expanded));
    return;
  }
  const project = e.target.closest('[data-open-project]');
  if (project) { openSavedProject(Number(project.dataset.openProject)); return; }
  if (e.target.closest('[data-journal-clear]')) { try { localStorage.removeItem(AI_JOURNAL_KEY); } catch { /* нет хранилища */ } renderAiJournal(); return; }
  if (e.target.closest('[data-continue="download"]')) { $('#download').click(); return; }
  const action = e.target.closest('[data-dash]')?.dataset.dash;
  if (action === 'home' || action === 'projects') {
    e.preventDefault();
    showDashboardSection(action);
    return;
  }
  if (action && action !== 'home') openWorkspace(action);
});
// Быстрый старт с главной: те же поля автопилота и тот же запуск, без лишнего перехода.
$('#quick-start')?.addEventListener('submit', e => {
  e.preventDefault();
  const niche = $('#qs-niche').value.trim();
  if (!niche) { $('#qs-niche').focus(); return; }
  userStartedProject = true;
  resetDesignSource();
  $('#auto-niche').value = niche;
  $('#auto-brand').value = $('#qs-brand').value.trim();
  openWorkspace('create');
  $('#auto').requestSubmit();
});
$('#dash-search')?.addEventListener('input', e => {
  dashboardQuery = e.target.value;
  renderDashboard();
});
// ---------- Описание формы ----------
const LIST_HINT = 'Одна позиция на строку: Название | Описание';
// Название группы с фотографиями: на него ссылаются кнопки «Настроить кадрирование» и «Управлять фотографиями».
const PHOTO_GROUP = 'Фотографии';
// Открывает группу фотографий в форме, раскрывая свёрнутую панель настроек.
function openPhotoGroup() {
  showPanelBlock('editor');
  if (document.body.classList.contains('workspace-settings-collapsed')) {
    document.body.classList.remove('workspace-settings-collapsed');
    const toggle = $('#toggle-settings');
    if (toggle) { toggle.setAttribute('aria-expanded', 'true'); toggle.textContent = 'Скрыть настройки'; }
  }
  editorSectionFilter = PHOTO_GROUP;
  const navigation = $('#form [data-editor-category]');
  if (navigation) navigation.value = editorSectionFilter;
  applyEditorNavigation();
  const group = [...$('#form').querySelectorAll('.group')].find(item => item.querySelector('summary')?.textContent.trim() === PHOTO_GROUP);
  if (group) group.open = true;
  return group;
}
const GROUPS = [
  ['Основа сайта', true, [
    ['brand', 'Бренд'], ['niche', 'Ниша', 'text', 'Например: кофейня, магазин телескопов, салон красоты'],
    ['title', 'Заголовок первого экрана'], ['description', 'Описание предложения', 'area'],
    ['cta', 'Текст главной кнопки'], ['ctaUrl', 'Ссылка главной кнопки', 'text', 'Необязательно. По умолчанию ведёт к разделу контактов'],
    ['@hideCTA', 'Скрыть главную кнопку вручную', 'hideCTA', 'Состояние сохраняется между пересборками.'],
    ['seoTitle', 'SEO-заголовок (title)', 'text', 'Необязательно. 30–60 символов. Если пусто — «Заголовок — Бренд»'],
    ['seoDescription', 'SEO-описание (meta description)', 'area', 'Необязательно. 120–160 символов. Если пусто — описание предложения'],
    ['canonicalUrl', 'Основной URL страницы (canonical)', 'text', 'Полный HTTPS-адрес опубликованной страницы без параметров и якоря. Оставьте пустым, если адрес ещё неизвестен.'],
  ]],
  ['Общие настройки сайта', false, [
    ['site.logo', 'Логотип сайта (URL изображения)', 'text', 'Общий логотип шапки для страниц сайта.'],
    ['site.socialImage', 'Обложка для превью ссылок (URL)', 'text', 'Используется, если у страницы нет собственного изображения для Open Graph.'],
    ['site.contacts.phone', 'Общий телефон'], ['site.contacts.email', 'Общий e-mail'],
    ['site.contacts.address', 'Общий адрес'], ['site.contacts.hours', 'Общие часы работы'],
    ['site.contacts.telegram', 'Общая ссылка Telegram', 'text', 'Полный HTTPS-адрес профиля или чата, например https://t.me/name. Кнопка появится только при корректной ссылке.'],
    ['site.contacts.max', 'Общая ссылка MAX', 'text', 'Вставьте публичную HTTPS-ссылку профиля или чата MAX. Кнопка появится только при корректной ссылке.'],
    ['site.header.tagline', 'Подпись рядом с брендом'], ['site.header.ctaLabel', 'Текст кнопки в шапке'],
    ['site.footer.note', 'Примечание в подвале'], ['site.footer.copyright', 'Строка авторских прав'],
  ]],
  ['Дизайн и фирменный стиль', false, [
    ['@stylePreset', 'Готовый стиль оформления', 'stylePreset', '20 согласованных сочетаний композиции, палитры и геометрии. После выбора каждый параметр можно менять вручную.'],
    ['@navStyle', 'Стиль шапки и навигации', 'navStyle', '20 вариантов расположения шапки, независимо от архитектуры страницы.'],
    ['@arch', 'Архитектура главной страницы', 'arch'], ['@palette', 'Палитра', 'palette'], ['@accent', 'Акцентный цвет', 'accent'],
    ['@visualIdentity', 'Новая визуальная система', 'visualIdentity', 'Новая система: палитры по нише, геометрия, типографика и интервалы. Можно включить отдельно, не меняя старые проекты.'],
    ['@mechanic', 'Поведение карточек', 'mechanic', 'Авто — движок выбирает по архитектуре и данным: раскрытие, переворот, колода, лента или мозаика. Всё работает с клавиатуры и без анимации'],
    ['@imageMask', 'Форма фотографий', 'imageMask', 'Авто — по форме углов и характеру бренда. Маска применяется только к фото, рамки фокуса не обрезаются'],
    ['@graphicDirection', 'Направление графики', 'graphicDirection', 'Стиль фото и заданий на графику: кинематографичная съёмка, макрофактура, студийная съёмка товара и др. Авто — по нише'],
    ['@artDirectionPreset', 'Сценарий арт-дирекции', 'artDirectionPreset', 'Согласованный комплект: архитектура и положение заголовка, шапка и навигация, стиль CTA, типографика, движение, свет, фактура и переходы. Явные настройки отдельных эффектов имеют приоритет'],
    ['@cinematicLayers', 'Фактура и свет', 'cinematicLayers', 'Зерно, бумага, полутон, сетка или сканлинии и световые слои первого экрана. Авто — по направлению графики. Только декор позади текста: контраст не меняется'],
    ['@transition', 'Переходы между секциями', 'transition', 'Мягкий градиентный ореол на стыке блоков без отдельной полосы и отступа. Цвета «Авто» согласованы с палитрой'],
    ['@revealEffect', 'Появление блоков', 'revealEffect', '25 вариантов: выезд с краёв, масштаб, размытие, шторка, поворот и объёмный вход. Ручной выбор включает появление. При «уменьшить движение» контент виден сразу'],
    ['revealSpeed', 'Скорость появления блоков', 'motionSpeed', '50% — медленно и плавно, 100% — стандартная скорость, 200% — быстро. Учитывается системная настройка уменьшения движения.'],
    ['textRevealSpeed', 'Скорость появления текста', 'motionSpeed', 'Отдельная скорость для анимированных заголовков. 50% — медленно, 100% — стандартно, 200% — быстро.'],
    ['@surfaceDepth', 'Пространственный дизайн (3D)', 'surfaceDepth', 'Четыре режима глубины заголовков, кнопок, карточек, галереи и секций. Индивидуальные стили ИИ сохраняются.'],
    ['@buttonStyle', 'Стиль кнопок', 'buttonStyle', '15 стилей: капсула, градиент, свечение, объём, выезжающая заливка, стрелка, стекло, неон и другие. Цвета — из палитры, контраст сохраняется'],
    ['@typeStyle', 'Стиль типографики', 'typeStyle', '15 стилей оформления заголовков поверх выбранных шрифтов: плотный, воздушный, прописные с разрядкой, курсив, крупный, капитель, маркер, нумерация и другие. Цвета не меняются'],
    ['@sectionLayout', 'Раскладка секций', 'sectionLayout', '15 раскладок: журнальная, смещённая, рамки, центр, липкий заголовок, чередование сторон, полосы, колонки, панели, рельс, узкая, широкая, номер секции, карточки-секции'],
    ['@textAnimation', 'Анимация текста', 'textAnimation', 'Сжатие трекинга, проявление из размытия, маркер и подчёркивание при прокрутке, подъём и наклон заголовков, печать надписи. Только без «уменьшить движение»'],
    ['@buttonAnimation', 'Анимация кнопок', 'buttonAnimation', 'Пульс, блик, волна от нажатия, толчок стрелки, обводка, подъём, упругое нажатие, дыхание свечения, желе, подчёркивание. Несовместимые со стилем кнопки сочетания пропускаются'],
    ['@effectMode', 'Режим выбора эффектов', 'effectMode', 'Авто — движок подбирает и обновляет эффекты; вручную — фиксированный выбор; смешанный — можно закрепить карточки или первый экран, остальное подбирается автоматически. Выбор запоминается при повторной генерации'],
    ['@cardEffect', 'Эффект карточек', 'cardEffect', '24 эффекта: прожектор, объёмный наклон, сатиновая кромка, блик, градиентная рамка, стопка, шторка, ч/б → цвет, расфокус соседей, ленты-бейджи (из поля «Бейдж»), счётчики чисел и другие. Выбор эффекта закрепляет его, остальные эффекты остаются автоматическими. Наведение дублируется фокусом с клавиатуры'],
    ['@heroEffect', 'Эффект первого экрана', 'heroEffect', '22 эффекта: аврора, мягкий свет мастерской, проявление из мягкого фокуса, сетка, туман, боке, звёзды, волны, морфинг, Кен Бёрнс, дуотон, слайд-шоу, градиент в буквах, бегущая строка, печатная машинка, раскрытие строк, параллакс, магнитная кнопка, прожектор. Фотоэффекты — только при наличии фото. Выбор закрепляет эффект первого экрана, остальные эффекты остаются автоматическими'],
    ['@motionStyle', 'Интенсивность движения', 'motionStyle', 'Авто подбирает эффекты по нише и бренду. Люкс — медленные малозаметные появления и сдержанные эффекты. Кинематографичный — выразительное движение. Статичный — автоматические эффекты без постоянной анимации; ручной выбор сохраняется'],
    ['@textEffect', 'Эффект текста', 'textEffect', 'Сменяющиеся фразы под заголовком (из заголовков преимуществ) или текст, проявляющийся при прокрутке. Отключается при «уменьшить движение»'],
    ['@fontPair', 'Пара шрифтов', 'fontPair', 'Работает при «Шрифты: Google Fonts». Авто — пара подбирается под характер типографики'],
    ['@fonts', 'Шрифты', 'fonts', 'Системные — страница без внешних запросов. Google Fonts — характерные шрифты с кириллицей, одинаковые на всех устройствах'],
    ['targetAudience', 'Аудитория', 'area', 'Если пусто — будет использована явно помеченная гипотеза'],
    ['brandCharacter', 'Характер бренда'],
    ['customPrompt', 'Свой промт', 'area', 'Ваши указания для нейросети: попадают в «Промт для AI» и во вкладку «ТЗ и анализ»'],
    ['@promptMode', 'Как использовать свой промт', 'promptMode'],
  ]],
  [PHOTO_GROUP, false, [
    ['images.hero', 'Изображение первого экрана (URL)'], ['images.heroAlt', 'Описание изображения (alt)'],
    ['@heroUpload', 'Загрузить фото первого экрана', 'upload-hero', 'JPG/PNG/WebP: до 8 МБ до оптимизации, WebP до 1 МБ после. GIF/AVIF: до 1 МБ.'],
    ['gallery', 'Галерея', 'list', 'Одна картинка на строку: URL | Подпись | ALT-текст (необязательно)'],
    ['@galleryUpload', 'Добавить фотографии в галерею', 'upload-gallery', 'Можно выбрать несколько снимков. Автооптимизация WebP; до 8 МБ исходник, до 1 МБ результат.'],
    ['@serviceUpload', 'Фото товара или услуги', 'upload-service', 'Выберите позицию и загрузите фото (автооптимизация WebP, до 8 МБ исходник).'],
  ]],
  ['Каталог и предложения', false, [
    ['servicesTitle', 'Заголовок раздела'], ['servicesIntro', 'Вступление', 'area'],
    ['services', 'Позиции', 'list', 'Название | Описание | Цена | URL картинки | ALT-текст | Категория | Бейдж (например, «Хит» — только если это правда). Последние поля необязательны. У магазина цены и категории включают фильтры, сортировку и корзину-заявку'],
    ['categories', 'Категории', 'list', 'Одна категория на строку'],
  ]],
  ['Содержание сайта', false, [
    ['@layout', 'Расположение блоков', 'layout', 'Перетащите мышью или переставьте кнопками ↑ ↓ (клавиатура: Tab до кнопки, Enter). Порядок сохраняется в проекте и экспорте. Секции можно двигать и прямо в предпросмотре — кнопка «Перетаскивать в предпросмотре».'],
    ['aboutTitle', 'Заголовок «О нас»'], ['aboutText', 'Текст «О нас»', 'area'],
    ['advantagesTitle', 'Заголовок преимуществ'], ['advantages', 'Преимущества', 'list', LIST_HINT],
    ['processTitle', 'Заголовок этапов работы'], ['process', 'Этапы работы', 'list', LIST_HINT],
    ['pricingTitle', 'Заголовок тарифов и пакетов'], ['pricing', 'Тарифы и пакеты', 'list', 'Название | Описание | Цена | URL картинки (необязательно). Показываются только введённые цены — движок ничего не придумывает.'],
    ['casesTitle', 'Заголовок кейсов'], ['cases', 'Кейсы и результаты', 'list', 'Проект или задача | Что сделали и какой подтверждённый результат получили | (пусто) | URL изображения (необязательно) | ALT-текст. Добавляйте только реальные результаты.'],
    ['comparisonTitle', 'Заголовок сравнения'], ['comparisons', 'Сравнение вариантов', 'list', 'Параметр | Этот вариант | Альтернатива. Добавляйте только проверенные характеристики; сравнение не заполняется догадками.'],
    ['comparisonPrimaryLabel', 'Сравнение: название первого варианта'], ['comparisonAlternativeLabel', 'Сравнение: название второго варианта'],
    ['chartTitle', 'Заголовок графика'], ['metrics', 'График и показатели', 'list', 'Число | Подпись | (необязательно единица измерения). Для шкалы указывайте числовое значение; публикуйте только подтверждённые данные.'],
    ['beforeAfterTitle', 'Заголовок «До и после»'], ['beforeAfter', 'Фото «До и после»', 'list', 'URL фото ДО | URL фото ПОСЛЕ | Подпись | ALT-текст. Нужны две фотографии одной работы с разрешением на публикацию.'],
    ['calculatorTitle', 'Заголовок калькулятора'], ['calculator.base', 'Калькулятор: базовая стоимость', 'number', 'Только ваша подтверждённая стартовая ставка. Оставьте пустым, чтобы не показывать калькулятор.'],
    ['calculator.perUnit', 'Калькулятор: цена за единицу', 'number', 'Число без валюты; единица измерения задаётся ниже. Итог будет помечен как предварительная оценка.'],
    ['calculator.unitLabel', 'Калькулятор: единица измерения'], ['calculator.max', 'Калькулятор: максимальное количество', 'number', 'Ограничивает ввод посетителя. Не задавайте лимит, если он не нужен.'],
    ['calculator.currency', 'Калькулятор: валюта', 'currency'],
    ['@quiz', 'Подбор по квизу', 'quiz', 'Необязательный короткий подбор: услуги из каталога + приоритет клиента. Результат можно перенести в заявку; внешние сервисы не нужны. Требуется не менее двух позиций.'],
    ['quizTitle', 'Заголовок квиза'],
    ['faqs', 'Вопросы и ответы', 'list', 'Один вопрос на строку: Вопрос | Ответ'],
    ['testimonials', 'Отзывы клиентов', 'list', 'Только реальные отзывы с разрешением на публикацию: Имя или подпись | Текст'],
    ['team', 'Команда', 'list', 'Имя | Роль | Цена (оставьте пустой) | URL фотографии | ALT-текст'],
    ['stats', 'Факты и цифры', 'list', 'Только подтверждённые данные: Показатель | Что именно подтверждает цифра'],
  ]],
  ['Контакты и заявки', false, [
    ['contactTitle', 'Заголовок'], ['contactText', 'Текст', 'area'],
    ['contacts.phone', 'Телефон'], ['contacts.email', 'E-mail'], ['contacts.address', 'Адрес'], ['contacts.hours', 'Часы работы'],
    ['contacts.telegram', 'Ссылка Telegram', 'text', 'Полный HTTPS-адрес профиля или чата, например https://t.me/name.'],
    ['contacts.max', 'Ссылка MAX', 'text', 'Публичная HTTPS-ссылка профиля или чата MAX.'],
    ['formAction', 'Адрес обработчика формы (https://…)', 'text', 'Если пусто и указан e-mail — форма откроет почтовую программу'],
  ]],
];

let editorSectionFilter = 'all';
let editorFieldQuery = '';
function applyEditorNavigation(scrollToSelection = false) {
  const form = $('#form');
  if (!form) return;
  const query = editorFieldQuery.trim().toLocaleLowerCase('ru');
  let visibleGroups = 0;
  let visibleFields = 0;
  let selectedGroup = null;
  for (const group of form.querySelectorAll('details.group')) {
    const title = group.querySelector('summary')?.textContent.trim() || '';
    const categoryMatch = Boolean(query) || editorSectionFilter === 'all' || title === editorSectionFilter;
    let groupHasMatch = false;
    for (const field of group.querySelectorAll('.field')) {
      const text = field.textContent.toLocaleLowerCase('ru');
      const matches = !query || text.includes(query);
      field.hidden = !matches;
    if (matches) groupHasMatch = true;
    }
    group.hidden = !categoryMatch || (Boolean(query) && !groupHasMatch);
    if (!group.hidden) {
      visibleGroups++;
      visibleFields += [...group.querySelectorAll('.field')].filter(field => !field.hidden).length;
      if (title === editorSectionFilter) selectedGroup = group;
      if (query || editorSectionFilter !== 'all') group.open = true;
    }
  }
  const status = form.querySelector('[data-editor-nav-status]');
  if (status) status.textContent = query
    ? `Найдено: ${visibleFields} настроек в ${visibleGroups} разделах`
    : editorSectionFilter === 'all' ? `${GROUPS.length} разделов` : 'Показан один раздел';
  if (scrollToSelection && selectedGroup) selectedGroup.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

const get = path => path.split('.').reduce((o, k) => (o == null ? undefined : o[k]), state.raw);
function set(path, value) {
  const keys = path.split('.');
  let o = state.raw;
  for (const k of keys.slice(0, -1)) o = o[k] = o[k] && typeof o[k] === 'object' ? o[k] : {};
  o[keys.at(-1)] = value;
}
const rowsToText = (rows, path) => (Array.isArray(rows) ? rows : []).map(r => {
  if (path === 'categories') return String(r);
  if (path === 'gallery') return String(r.src || '').startsWith('data:image/') ? '' : [r.src, r.caption, r.alt].filter((v,i)=>i===0 || v).join(' | ');
  if (path === 'beforeAfter') return [r.before, r.after, r.title, r.alt].join(' | ');
  const a = Array.isArray(r) ? r.slice(0, 7) : [r.title, r.text, r.price, r.image, r.alt, r.category, r.badge];
  const cells = a.map(x => x ?? '');
  if (path === 'services' && String(cells[3] || '').startsWith('data:image/')) cells[3] = '';
  while (cells.length > 1 && !cells.at(-1)) cells.pop();
  return cells.join(' | ');
}).join('\n');
function textToRows(text, path) {
  const rows = text.split('\n').map(l => l.split('|').map(s => s.trim())).filter(r => r.some(Boolean));
  if (path === 'categories') return rows.map(r => r[0]);
  if (path === 'gallery') {
    const embedded = (state.raw.gallery || []).filter(g => String(g.src || '').startsWith('data:image/'));
    const current = (state.raw.gallery || []).filter(g => !String(g.src || '').startsWith('data:image/'));
    return [...rows.map((r, i) => {
      const old = current.find(g => g.src === r[0]) || (rows.length === current.length ? current[i] : null);
      return { ...(old?.id ? { id: old.id } : {}), src: r[0], caption: r[1] || '', alt: r[2] || '' };
    }), ...embedded];
  }
  if (path === 'beforeAfter') {
    const current = state.raw.beforeAfter || [];
    return rows.map((row, i) => {
      const old = current.find(item => (Array.isArray(item) ? item[0] : item.before) === row[0]) || (rows.length === current.length ? current[i] : null);
      const id = Array.isArray(old) ? old[4] : old?.id;
      if (id) row[4] = id;
      return row;
    });
  }
  if (path === 'services') return rows.map((row, i) => {
    const current = state.raw.services || [];
    const old = current.find(s => (Array.isArray(s) ? s[0] : s.title) === row[0]) || (rows.length === current.length ? current[i] : null);
    const image = Array.isArray(old) ? old[3] : old?.image;
    const oldAlt = Array.isArray(old) ? old[4] : old?.alt;
    const oldId = Array.isArray(old) ? old[7] : old?.id;
    if (String(image || '').startsWith('data:image/')) row[3] = image;
    if (!row[4] && oldAlt) row[4] = oldAlt;
    if (oldId) row[7] = oldId;
    return row;
  });
  if (['advantages', 'process', 'faqs', 'testimonials', 'team', 'stats', 'pricing', 'cases', 'comparisons', 'metrics'].includes(path)) {
    const current = state.raw[path] || [];
    return rows.map((row, i) => {
      const old = current.find(item => (Array.isArray(item) ? item[0] : item.title) === row[0]) || (rows.length === current.length ? current[i] : null);
      const id = Array.isArray(old) ? old[7] : old?.id;
      if (!id) return row;
      const cells = row.slice(0, 7);
      cells[7] = id;
      return cells;
    });
  }
  return rows;
}

function cropCoordinate(value) {
  const n = Number(value);
  return value !== undefined && value !== null && value !== '' && Number.isFinite(n) ? Math.max(0, Math.min(100, n)) : 50;
}

function cropEditor(role, index = 0, src = '') {
  const root = state.raw.imageArtDirection || {};
  const entry = role === 'hero' ? root.hero : (root[role] || {})[index];
  const viewports = [['desktop','Компьютер','16 / 9'],['tablet','Планшет','4 / 3'],['mobile','Телефон','3 / 4']];
  const previews = src ? '<div class="crop-live-previews" aria-label="Предпросмотр кадрирования">' + viewports.map(([key,label,ratio]) => {
    const v = entry && entry[key] || {};
    const x = cropCoordinate(v.x), y = cropCoordinate(v.y);
    return '<figure class="crop-live"><figcaption>' + label + '</figcaption><div class="crop-live__frame" style="aspect-ratio:' + ratio + '"><img src="' + esc(src) + '" alt="" data-crop-preview-role="' + role + '" data-crop-preview-index="' + index + '" data-crop-preview-viewport="' + key + '" style="object-position:' + x + '% ' + y + '%"></div></figure>';
  }).join('') + '</div>' : '';
  return '<details class="crop-editor"><summary>Кадрирование для экранов</summary>' + previews + '<div class="crop-editor__grid">' + viewports.map(([key,label]) => { const v = entry && entry[key] || {}; return '<fieldset><legend>' + label + '</legend>' + ['x','y'].map(axis => { const n = cropCoordinate(v[axis]); return '<label>' + (axis === 'x' ? 'По горизонтали' : 'По вертикали') + ' <output>' + n + '%</output><input type="range" min="0" max="100" value="' + n + '" data-crop="' + role + '" data-crop-index="' + index + '" data-crop-viewport="' + key + '" data-crop-axis="' + axis + '"></label>'; }).join('') + '</fieldset>'; }).join('') + '</div><p class="note">Предпросмотр показывает обрезку для пропорций экранов. 0% — левый/верхний край, 50% — центр, 100% — правый/нижний край. Проверьте, чтобы важные детали и лица не попадали под текст или за границу кадра.</p></details>';
}
function writeCrop(role, index, viewport, axis, value) {
  const root = state.raw.imageArtDirection || (state.raw.imageArtDirection = {});
  const bucket = role === 'hero' ? (root.hero || (root.hero = {})) : ((root[role] || (root[role] = {}))[index] || (root[role][index] = {}));
  bucket[viewport] = bucket[viewport] || { x: 50, y: 50 };
  bucket[viewport][axis] = Math.max(0, Math.min(100, Number(value) || 0));
}

const VISUAL_PREVIEW_CONTROLS = new Set([
  'stylePreset', 'arch', 'navStyle', 'palette', 'imageMask', 'visualIdentityPalette', 'visualIdentityShape',
  'cinematicLayers', 'sectionLayout', 'surfaceDepth', 'buttonStyle', 'cardEffect', 'heroEffect', 'motionStyle', 'effectMode',
  'artDirectionPreset', 'graphicDirection', 'textEffect', 'fontPair', 'typeStyle', 'revealEffect', 'mechanic',
]);
let visualPreviewFrame = null;
let visualPreviewSequence = 0;
let visualPreviewTimer = 0;
let visualPreviewRequest = 0;
let visualPreviewKey = '';
let visualPreviewWorker = null;
let visualPreviewWorkerFailed = false;

function getVisualPreviewWorker() {
  if (visualPreviewWorker || visualPreviewWorkerFailed || typeof Worker === 'undefined') return visualPreviewWorker;
  try {
    visualPreviewWorker = new Worker(new URL('./visual-preview-worker.js', import.meta.url), { type: 'module' });
    visualPreviewWorker.addEventListener('message', event => {
      const { request, html, error } = event.data || {};
      if (request !== visualPreviewRequest || !result) return;
      if (error) { console.warn('Не удалось показать вариант оформления', error); dismissVisualPreview(); return; }
      if (!html) return;
      showPreviewHtml(html);
    });
    visualPreviewWorker.addEventListener('error', event => {
      console.warn('Фоновый предпросмотр остановлен', event.message || 'ошибка Worker');
      visualPreviewWorker?.terminate();
      visualPreviewWorker = null;
      visualPreviewWorkerFailed = true;
    });
  } catch (error) {
    console.warn('Фоновый предпросмотр недоступен', error);
    visualPreviewWorkerFailed = true;
  }
  return visualPreviewWorker;
}

function enhanceVisualOptionControls() {
  for (const select of $('#form').querySelectorAll('select[data-special]')) {
    const special = select.dataset.special;
    if (!VISUAL_PREVIEW_CONTROLS.has(special) || select.disabled || select.dataset.previewEnhanced) continue;
    select.dataset.previewEnhanced = 'true';
    const selectedOption = () => [...select.options].find(option => option.value === select.value)?.textContent.trim() || 'Авто';
    const group = document.createElement('details');
    group.className = 'visual-option-preview';
    group.dataset.special = special;
    group.open = false;
    const summary = document.createElement('summary');
    summary.className = 'visual-option-preview__summary';
    summary.textContent = `Варианты оформления · ${selectedOption()}`;
    const listWrap = document.createElement('div');
    listWrap.className = 'visual-option-preview__content';
    const list = document.createElement('div');
    list.className = 'visual-option-preview__list';
    list.setAttribute('role', 'listbox');
    list.setAttribute('aria-label', 'Варианты оформления: наведите для предпросмотра, нажмите для выбора');
    for (const option of select.options) {
      if (option.disabled) continue;
      const choice = document.createElement('button');
      choice.type = 'button';
      choice.className = 'visual-option-preview__choice';
      choice.dataset.previewValue = option.value;
      choice.setAttribute('role', 'option');
      choice.setAttribute('aria-selected', String(option.value === select.value));
      choice.textContent = option.textContent.trim();
      list.append(choice);
    }
    const hint = document.createElement('small');
    hint.textContent = 'Наведите или перейдите клавишей Tab для просмотра на холсте; нажмите, чтобы применить.';
    listWrap.append(list, hint);
    group.append(summary, listWrap);
    select.hidden = true;
    select.tabIndex = -1;
    select.setAttribute('aria-hidden', 'true');
    (select.closest('.field') || select.parentElement).after(group);
    select.addEventListener('change', () => {
      list.querySelectorAll('[role="option"]').forEach(item => item.setAttribute('aria-selected', String(item.dataset.previewValue === select.value)));
      summary.textContent = `Варианты оформления · ${selectedOption()}`;
      dismissVisualPreview();
    });
    const previewChoice = event => {
      const choice = event.target.closest('[data-preview-value]');
      if (choice && list.contains(choice)) renderOptionPreview(special, choice.dataset.previewValue);
    };
    list.addEventListener('pointerover', previewChoice);
    list.addEventListener('focusin', previewChoice);
    list.addEventListener('click', event => {
      const choice = event.target.closest('[data-preview-value]');
      if (!choice || !list.contains(choice)) return;
      const changed = select.value !== choice.dataset.previewValue;
      select.value = choice.dataset.previewValue;
      list.querySelectorAll('[role="option"]').forEach(item => item.setAttribute('aria-selected', String(item === choice)));
      if (changed) {
        select.dispatchEvent(new Event('input', { bubbles: true }));
        select.dispatchEvent(new Event('change', { bubbles: true }));
      } else dismissVisualPreview();
      group.open = false;
    });
    group.addEventListener('pointerleave', event => { if (!group.contains(event.relatedTarget)) dismissVisualPreview(); });
    group.addEventListener('focusout', event => { if (!group.contains(event.relatedTarget)) dismissVisualPreview(); });
  }
}

function previewRawWithOption(special, value) {
  const next = JSON.parse(JSON.stringify(state.raw));
  const put = (key, item) => { if (item) next[key] = item; else delete next[key]; };
  if (special === 'stylePreset') {
    const preset = STYLE_PRESETS.find(item => item.id === value);
    if (!preset) return null;
    next.stylePresetId = preset.id;
    next.architecture = preset.architecture; next.architectureMode = 'exact'; delete next.designArchitecture;
    next.visualIdentityEnabled = true; next.visualIdentityPaletteId = preset.palette;
    next.visualIdentityShapeId = preset.shape; next.cinematicLayers = preset.background;
  } else if (special === 'arch') {
    const [mode, id] = value.split(':');
    next.architectureMode = mode === 'exact' || mode === 'family' ? mode : 'auto';
    next.architecture = mode === 'exact' ? id : 'auto';
    if (mode === 'family') next.designArchitecture = id; else delete next.designArchitecture;
  } else if (special === 'palette') {
    next.palette = { light: 'Светлая', dark: 'Тёмная', auto: '' }[value] || '';
    next.paletteLocked = value !== 'auto';
  } else if (special === 'navStyle') put('navStyle', value);
  else if (special === 'visualIdentityPalette') put('visualIdentityPaletteId', value);
  else if (special === 'visualIdentityShape') put('visualIdentityShapeId', value);
  else if (special === 'mechanic') put('itemsMechanic', value);
  else if (special === 'cardEffect' || special === 'heroEffect') { put(special, value); next.effectMode = 'mixed'; }
  else if (special === 'effectMode') {
    next.effectMode = value;
    if (value === 'auto') { delete next.cardEffect; delete next.heroEffect; delete next.effectsAvoid; }
    if (value === 'manual') { next.cardEffect ||= 'layered-shadow'; next.heroEffect ||= 'none'; }
  } else if (special === 'fontPair') { put('fontPair', value); if (value) next.fonts = 'web'; }
  else put(special, value);
  return next;
}

function renderOptionPreview(special, value) {
  const key = `${special}\\u0000${value}`;
  if (key === visualPreviewKey) return;
  visualPreviewKey = key;
  clearTimeout(visualPreviewTimer);
  const request = ++visualPreviewRequest;
  visualPreviewTimer = setTimeout(() => {
    if (request !== visualPreviewRequest || !result) return;
    const worker = getVisualPreviewWorker();
    if (worker) {
      try { worker.postMessage({ request, raw: previewRawWithOption(special, value), registry: registry() }); }
      catch (error) { console.warn('Не удалось отправить предпросмотр в фоновый процесс', error); dismissVisualPreview(); }
      return;
    }
    // Older browsers retain a usable preview; defer its synchronous generation
    // until the browser is idle so pointer and scroll input stays responsive.
    const generateFallback = () => {
      if (request !== visualPreviewRequest || !result) return;
      try { showPreviewHtml(generate(previewRawWithOption(special, value), { registry: registry() }).html); }
      catch (error) { console.warn('Не удалось показать вариант оформления', error); dismissVisualPreview(); }
    };
    if ('requestIdleCallback' in window) window.requestIdleCallback(generateFallback, { timeout: 700 });
    else setTimeout(generateFallback, 120);
  }, 70);
}

function showPreviewHtml(html) {
  const sequence = ++visualPreviewSequence;
  const host = $('#view-preview');
  const previous = visualPreviewFrame;
  const frame = document.createElement('iframe');
  frame.title = 'Временный предпросмотр варианта';
  frame.className = 'visual-option-preview-frame';
  frame.setAttribute('sandbox', 'allow-scripts');
  frame.setAttribute('aria-hidden', 'true');
  host.append(frame);
  visualPreviewFrame = frame;
  frame.addEventListener('load', () => {
    if (sequence !== visualPreviewSequence || !frame.isConnected) {
      frame.remove();
      return;
    }
    const scroll = readCanvasFrameScroll();
    frame.contentWindow?.postMessage({ type: 'uds-canvas-restore-scroll', x: scroll.x, y: scroll.y }, '*');
    requestAnimationFrame(() => { if (sequence === visualPreviewSequence && frame.isConnected) frame.classList.add('is-visible'); });
    if (previous && previous !== frame) setTimeout(() => previous.remove(), 240);
  }, { once: true });
  frame.srcdoc = previewHtml(html);
}

function dismissVisualPreview() {
  clearTimeout(visualPreviewTimer);
  ++visualPreviewRequest;
  ++visualPreviewSequence;
  visualPreviewKey = '';
  visualPreviewFrame = null;
  document.querySelectorAll('#view-preview iframe.visual-option-preview-frame').forEach(frame => frame.remove());
}

function buildForm() {
  const arch = normalizeProject(state.raw).architecture;
  const archValue = arch.mode === 'exact' ? `exact:${arch.exact}` : arch.mode === 'family' ? `family:${arch.family}` : 'auto';
  const p = normalizeProject(state.raw);
  const editorNavigation = `<div class="editor-navigation"><label for="editor-section-select">Раздел редактора</label><div class="editor-navigation__controls"><select id="editor-section-select" data-editor-category aria-label="Раздел редактора"><option value="all"${editorSectionFilter === 'all' ? ' selected' : ''}>Все разделы</option>${GROUPS.map(([title]) => `<option value="${esc(title)}"${editorSectionFilter === title ? ' selected' : ''}>${esc(title)}</option>`).join('')}</select><input type="search" data-editor-search value="${esc(editorFieldQuery)}" placeholder="Найти настройку…" aria-label="Найти настройку"></div><small data-editor-nav-status aria-live="polite"></small></div>`;
  const pagesPanel = '<details class="site-pages"><summary>Страницы сайта · ' + esc(state.raw.sitePages?.activePath || '/') + '</summary><small>Для новой страницы введите адрес и название. После добавления выберите её в списке. Бренд, стили, шапка и подвал общие. Для ZIP укажите корневой HTTPS-адрес на главной.</small></details>';
  const html = editorNavigation + pagesPanel + GROUPS.map(([title, open, fields]) => `<details class="group"${open ? ' open' : ''}><summary>${title}</summary><div class="fields">${fields.map(([path, label, type = 'text', hint = '']) => {
    const id = 'f-' + path.replace(/[^a-z]/gi, '-');
    const small = hint ? `<small id="${id}-h">${hint}</small>` : '';
    const d = hint ? ` aria-describedby="${id}-h"` : '';
    let control;
    if (type === 'area') control = `<textarea id="${id}" data-path="${path}"${d}>${esc(get(path))}</textarea>`;
    else if (type === 'number') control = `<input id="${id}" type="number" min="0" step="any" data-path="${path}" value="${esc(get(path) ?? '')}"${d}>`;
    else if (type === 'currency') control = `<select id="${id}" data-path="${path}">${[['RUB','₽ — рубль'],['USD','$ — доллар США'],['EUR','€ — евро'],['KZT','₸ — тенге'],['BYN','Br — белорусский рубль'],['GBP','£ — фунт стерлингов']].map(([code,label]) => `<option value="${code}"${get(path) === code ? ' selected' : ''}>${label}</option>`).join('')}</select>`;
    else if (type === 'hideCTA') control = `<label class="row"><input type="checkbox" data-hide-cta${state.raw.fieldStates?.cta === 'hidden' ? ' checked' : ''}> Не показывать CTA</label>`;
    else if (type === 'quiz') control = `<label class="row"><input type="checkbox" data-special="quizEnabled"${state.raw.quiz?.enabled === true ? ' checked' : ''}> Добавить квиз на страницу</label>`;
    else if (type === 'list') control = `<textarea id="${id}" class="list" data-list="${path}"${d} spellcheck="false">${esc(rowsToText(get(path), path))}</textarea>`;
    else if (type === 'arch') control = `<select id="${id}" data-special="arch">
<option value="auto">${LEGACY_LABELS.auto}</option>
<optgroup label="Семейства (как в редакторе Landing Studio)">${Object.entries(LEGACY_LABELS).filter(([k]) => k !== 'auto').map(([k, v]) => `<option value="family:${k}">${v}</option>`).join('')}</optgroup>
<optgroup label="Точная архитектура">${Object.entries(ARCHETYPES).map(([k, a]) => `<option value="exact:${k}">${a.name} — ${a.ru}</option>`).join('')}</optgroup></select>`.replace(`value="${archValue}"`, `value="${archValue}" selected`);
    else if (type === 'stylePreset') control = `<select id="${id}" data-special="stylePreset"><option value="">Выберите готовое сочетание</option>${STYLE_PRESETS.map(item => `<option value="${item.id}"${state.raw.stylePresetId === item.id ? ' selected' : ''}>${esc(item.name)}</option>`).join('')}</select>`;
    else if (type === 'navStyle') control = `<select id="${id}" data-special="navStyle"><option value="">Авто — по архитектуре</option>${Object.entries(NAV_LABELS).map(([key, label]) => `<option value="${esc(key)}"${state.raw.navStyle === key ? ' selected' : ''}>${esc(key)} — ${esc(label)}</option>`).join('')}</select>`;
    else if (type === 'palette') control = `<select id="${id}" data-special="palette">${[['auto', 'Автоматически по нише'], ['light', 'Светлая'], ['dark', 'Тёмная']].map(([k, v]) => `<option value="${k}"${p.palette === k ? ' selected' : ''}>${v}</option>`).join('')}</select>`;
    else if (type === 'visualIdentity') {
      const options = listVisualIdentityOptions();
      const enabled = state.raw.visualIdentityEnabled === true;
      const palette = state.raw.visualIdentityPaletteId || '';
      const shape = state.raw.visualIdentityShapeId || '';
      control = `<label class="row"><input type="checkbox" data-special="visualIdentityEnabled"${enabled ? ' checked' : ''}> Включить новую систему</label>
        <label for="${id}-palette">Палитра</label><select id="${id}-palette" data-special="visualIdentityPalette"><option value="">Автоматически по нише</option>${options.palettes.map(item => `<option value="${item.id}"${palette === item.id ? ' selected' : ''}>${esc(item.name)} — ${item.mode === 'dark' ? 'тёмная' : 'светлая'}</option>`).join('')}</select>
        <label for="${id}-shape">Геометрия</label><select id="${id}-shape" data-special="visualIdentityShape"><option value="">Автоматически</option>${options.shapes.map(item => `<option value="${item.id}"${shape === item.id ? ' selected' : ''}>${esc(item.id)} — ${esc(item.card)}</option>`).join('')}</select>
        <small>Предпросмотр обновится автоматически. Выбор сохраняется вместе с проектом.</small>`;
    }
    else if (type === 'promptMode') control = `<select id="${id}" data-special="promptMode">${[['append', 'Дополнить стандартный — мои указания важнее'], ['replace', 'Заменить стандартный моим']].map(([k, v]) => `<option value="${k}"${p.customPromptMode === k ? ' selected' : ''}>${v}</option>`).join('')}</select>`;
    else if (type === 'mechanic') control = `<select id="${id}" data-special="mechanic"${d}><option value="">Авто</option>${Object.entries(MECHANICS).map(([k, v]) => `<option value="${k}"${state.raw.itemsMechanic === k ? ' selected' : ''}>${esc(v.split(':')[0])}</option>`).join('')}</select>`;
    else if (type === 'imageMask') { const dict = MASKS; control = `<select id="${id}" data-special="${type}"${d}><option value="">Авто</option>${Object.entries(dict).map(([k, v]) => `<option value="${k}"${state.raw[type] === k ? ' selected' : ''}>${esc(v.split(':')[0])}</option>`).join('')}</select>`; }
    else if (type === 'transition') {
      const t = state.raw, tr = result?.concept?.visualSystem?.transition, pal = result?.concept?.visualSystem?.palette || {};
      const color = (key, label, auto) => `<div class="transition-color"><label for="${id}-${key}">${label}</label><input type="color" id="${id}-${key}" data-special="${key}" value="${esc(t[key] || auto || '#888888')}"><span class="note" data-transition-state="${key}">${t[key] ? esc(t[key]) : 'авто'}</span><button type="button" data-transition-reset="${key}"${t[key] ? '' : ' disabled'}>Авто</button></div>`;
      const range = (key, label, [min, max], step, value, unit) => `<label for="${id}-${key}">${label}: <output data-transition-out="${key}">${value}${unit}</output></label><input type="range" id="${id}-${key}" data-special="${key}" min="${min}" max="${max}" step="${step}" value="${value}" data-unit="${unit}">`;
      control = `<p class="note transition-fixed">Постоянный мягкий градиент между первым экраном и каждым блоком. Можно настроить цвета, угол и высоту.</p>
        <div class="transition-gradient" role="group" aria-label="Настройка градиента перехода">
        ${color('transitionFrom', 'Цвет начала', pal.accent)}${color('transitionTo', 'Цвет конца', pal.accentInk || pal.accent)}
        ${range('transitionAngle', 'Угол', TRANSITION_LIMITS.angle, 15, tr?.angle ?? 180, '°')}
        ${range('transitionHeight', 'Высота', TRANSITION_LIMITS.height, 4, tr?.height ?? 72, ' px')}
        ${range('transitionIntensity', 'Интенсивность', TRANSITION_LIMITS.intensity, 5, tr?.intensity ?? 40, '%')}
        </div>`;
    }
    else if (type === 'typeStyle') control = `<select id="${id}" data-special="typeStyle"${d}><option value="">Авто — по шрифтам и архитектуре</option><option value="none"${state.raw.typeStyle === 'none' ? ' selected' : ''}>Без</option>${Object.entries(TYPE_STYLES).map(([k, v]) => `<option value="${k}"${state.raw.typeStyle === k ? ' selected' : ''}>${esc(v)}</option>`).join('')}</select>`;
    else if (type === 'sectionLayout') control = `<select id="${id}" data-special="sectionLayout"${d}><option value="">Авто — с проверкой на повторы</option>${Object.entries(SECTION_LAYOUTS).map(([k, v]) => `<option value="${k}"${state.raw.sectionLayout === k ? ' selected' : ''}>${esc(v)}</option>`).join('')}</select>`;
    else if (type === 'textAnimation') control = `<select id="${id}" data-special="textAnimation"${d}><option value="">Авто — по плану движения</option><option value="none"${state.raw.textAnimation === 'none' ? ' selected' : ''}>Без</option>${Object.entries(TEXT_ANIMATIONS).map(([k, v]) => `<option value="${k}"${state.raw.textAnimation === k ? ' selected' : ''}>${esc(v)}</option>`).join('')}</select>`;
    else if (type === 'buttonAnimation') control = `<select id="${id}" data-special="buttonAnimation"${d}><option value="">Авто — по плану движения</option><option value="none"${state.raw.buttonAnimation === 'none' ? ' selected' : ''}>Без</option>${Object.entries(BUTTON_ANIMATIONS).map(([k, v]) => `<option value="${k}"${state.raw.buttonAnimation === k ? ' selected' : ''}>${esc(v)}</option>`).join('')}</select>`;
    else if (type === 'effectMode') {
      const mode = state.raw.effectMode || (state.raw.cardEffect || state.raw.heroEffect ? 'mixed' : 'auto');
      control = `<select id="${id}" data-special="effectMode"${d}>${[['auto','Авто'],['manual','Выбрать вручную'],['mixed','Смешанный']].map(([k,v]) => `<option value="${k}"${mode === k ? ' selected' : ''}>${v}</option>`).join('')}</select>`;
    }
    else if (type === 'cardEffect') { const mode = state.raw.effectMode || (state.raw.cardEffect || state.raw.heroEffect ? 'mixed' : 'auto'); control = `<select id="${id}" data-special="cardEffect"${d}><option value="">${mode === 'manual' ? 'По умолчанию проекта' : 'Авто — по архитектуре и классу'}</option><option value="none"${state.raw.cardEffect === 'none' ? ' selected' : ''}>Без эффекта</option>${Object.entries(CARD_EFFECTS).map(([k, v]) => `<option value="${k}"${state.raw.cardEffect === k ? ' selected' : ''}>${esc(v)}</option>`).join('')}</select>`; }
    else if (type === 'heroEffect') { const mode = state.raw.effectMode || (state.raw.cardEffect || state.raw.heroEffect ? 'mixed' : 'auto'); const { all: photoCount, gallery: galleryPhotoCount } = sourcePhotoCounts(state.raw); const needsPhoto = new Set(['ken-burns', 'double-exposure', 'photo-wipe', 'duotone']); control = `<select id="${id}" data-special="heroEffect"${d}><option value="">${mode === 'manual' ? 'По умолчанию проекта' : 'Авто — по архитектуре, классу и фото'}</option><option value="none"${state.raw.heroEffect === 'none' ? ' selected' : ''}>Без эффекта</option>${Object.entries(HERO_EFFECTS).map(([k, v]) => { const unavailable = needsPhoto.has(k) ? photoCount < 1 : k === 'slideshow' ? galleryPhotoCount < 2 : false; return `<option value="${k}"${state.raw.heroEffect === k ? ' selected' : ''}${unavailable ? ' disabled' : ''}>${esc(v)}${unavailable ? (k === 'slideshow' ? ' — нужны 2 фото в галерее' : ' — нужно фото') : ''}</option>`; }).join('')}</select>`; }
    else if (type === 'motionStyle') control = `<select id="${id}" data-special="motionStyle"${d}><option value=""${!state.raw.motionStyle ? ' selected' : ''}>Авто — по нише и бренду</option><option value="luxury"${state.raw.motionStyle === 'luxury' ? ' selected' : ''}>Люкс — медленно и сдержанно</option><option value="cinematic"${state.raw.motionStyle === 'cinematic' ? ' selected' : ''}>Кинематографичный — выразительный</option><option value="static"${state.raw.motionStyle === 'static' ? ' selected' : ''}>Статичный — минимум движения</option></select>`;
    else if (type === 'artDirectionPreset') control = `<select id="${id}" data-special="artDirectionPreset"${d}><option value=""${!state.raw.artDirectionPreset ? ' selected' : ''}>Авто — под нишу и содержимое</option>${Object.entries(ART_DIRECTION_PRESETS).map(([k, v]) => `<option value="${k}"${state.raw.artDirectionPreset === k ? ' selected' : ''}>${esc(v.label)}</option>`).join('')}</select>`;
    else if (type === 'layout') control = layoutControl(id);
    else if (type === 'revealEffect') control = `<select id="${id}" data-special="revealEffect"${d}><option value="">Авто — по плану движения</option>${Object.entries(REVEALS).map(([k, v]) => `<option value="${k}"${state.raw.revealEffect === k ? ' selected' : ''}>${esc(v)}</option>`).join('')}</select>`;
    else if (type === 'motionSpeed') { const value = Math.min(200, Math.max(50, Number(state.raw[path]) || 100)); control = `<label for="${id}">Скорость: <output id="${id}-out">${value}%</output></label><input id="${id}" type="range" min="50" max="200" step="10" value="${value}" data-special="${path}">`; }
    else if (type === 'surfaceDepth') control = `<select id="${id}" data-special="surfaceDepth"${d}>${Object.entries(SURFACE_DEPTH_MODES).map(([mode,entry])=>`<option value="${mode}"${resolveSurfaceDepth(state.raw.surfaceDepth)===mode?' selected':''}>${esc(entry.label)}</option>`).join('')}</select>`;
    else if (type === 'buttonStyle') control = `<select id="${id}" data-special="buttonStyle"${d}><option value="">Авто — по архитектуре и классу</option>${Object.entries(BUTTONS).map(([k, v]) => `<option value="${k}"${state.raw.buttonStyle === k ? ' selected' : ''}>${esc(v)}</option>`).join('')}</select>`;
    else if (type === 'cinematicLayers') control = `<select id="${id}" data-special="cinematicLayers"${d}><option value="">Авто — по направлению графики</option>${Object.entries(CINEMATIC_PRESETS).map(([k, v]) => `<option value="${k}"${state.raw.cinematicLayers === k ? ' selected' : ''}>${esc(v.label)}</option>`).join('')}</select>`;
    else if (type === 'graphicDirection') control = `<select id="${id}" data-special="graphicDirection"${d}><option value="">Авто</option>${Object.entries(GRAPHIC_DIRECTIONS).map(([k, v]) => `<option value="${k}"${state.raw.graphicDirection === k ? ' selected' : ''}>${esc(v.ru)}</option>`).join('')}</select>`;
    else if (type === 'textEffect') control = `<select id="${id}" data-special="textEffect"${d}><option value="">Авто</option>${Object.entries(TEXT_EFFECTS).map(([k, v]) => `<option value="${k}"${state.raw.textEffect === k ? ' selected' : ''}>${esc(v.split(':')[0])}</option>`).join('')}</select>`;
    else if (type === 'fontPair') control = `<select id="${id}" data-special="fontPair"${d}><option value="">Авто</option>${Object.values(WEB_FONT_PAIRS).flat().map(pr => `<option value="${esc(pr.display[0])}"${state.raw.fontPair === pr.display[0] ? ' selected' : ''}>${esc(pr.display[0] + ' + ' + pr.body[0])}${pr.accent ? ' · акцент ' + esc(pr.accent[0]) : ''}</option>`).join('')}</select>`;
    else if (type === 'fonts') control = `<select id="${id}" data-special="fonts"${d}>${[['system', 'Системные'], ['web', 'Google Fonts (с кириллицей)']].map(([k, v]) => `<option value="${k}"${p.fonts === k ? ' selected' : ''}>${v}</option>`).join('')}</select>`;
    else if (type === 'accent') control = `<div class="row"><input type="color" id="${id}" data-special="accent" value="${p.accent || '#888888'}"${p.accent ? '' : ' disabled'}><input type="checkbox" id="${id}-auto" data-special="accent-auto"${p.accent ? '' : ' checked'}><label for="${id}-auto">подобрать автоматически</label></div>`;
    else if (type === 'upload-hero') control = `<input id="${id}" type="file" accept="image/jpeg,image/png,image/webp,image/gif,image/avif" data-upload="hero"><div class="media-preview">${p.images.hero ? `<figure><img src="${esc(p.images.hero)}" alt=""><label>ALT-текст <input type="text" data-hero-alt value="${esc(state.raw.images?.heroAlt || '')}" placeholder="Что изображено на фото"></label><button type="button" data-remove-image="hero">Удалить фото</button>${state.raw.images?.heroMobile ? `<div class="mobile-hero-asset"><img src="${esc(state.raw.images.heroMobile)}" alt=""><span>Отдельное фото для телефона</span><button type="button" data-remove-image="hero-mobile">Удалить мобильное фото</button></div>` : `<label class="mobile-hero-upload">Отдельная композиция для телефона <input type="file" accept="image/jpeg,image/png,image/webp,image/gif,image/avif" data-upload="hero-mobile"></label>`}</figure>${cropEditor("hero", 0, p.images.hero)}` : '<span class="note">Фото пока не загружено — будет использован графический мотив.</span>'}</div>`;
    else if (type === 'upload-gallery') control = `<input id="${id}" type="file" accept="image/jpeg,image/png,image/webp,image/gif,image/avif" multiple data-upload="gallery"><div class="media-preview media-preview--grid">${(p.gallery || []).map((g,i) => `<figure draggable="true" data-gallery-item="${i}"><img src="${esc(g.src)}" alt="${esc(g.alt)}"><figcaption>${esc(g.caption || `Фото ${i+1}`)}</figcaption><label>Название / подпись <input type="text" data-gallery-caption="${i}" value="${esc(g.caption || '')}" maxlength="180" placeholder="Подпись, которая появится под фото"></label><label>ALT-текст <input type="text" data-gallery-alt="${i}" value="${esc(g.alt || '')}" placeholder="Что изображено на фото"></label><button type="button" data-remove-image="gallery:${i}">Удалить</button>${state.raw.imageArtDirection?.mobileSources?.gallery?.[i] ? `<div class="mobile-hero-asset"><img src="${esc(state.raw.imageArtDirection.mobileSources.gallery[i])}" alt=""><span>Мобильная версия фото</span><button type="button" data-remove-image="gallery-mobile:${i}">Удалить мобильное фото</button></div>` : `<label class="mobile-hero-upload">Отдельное фото для телефона <input type="file" accept="image/jpeg,image/png,image/webp,image/gif,image/avif" data-upload="gallery-mobile" data-image-index="${i}"></label>`}${cropEditor("gallery", i, g.src)}<div class="gallery-primary-controls">${i === 0 ? '<span class="gallery-primary-badge">★ Главное фото</span>' : `<button type="button" data-gallery-primary="${i}">Сделать главным</button>`}<button type="button" data-preview-gallery="${i}">Просмотр</button></div><div class="gallery-order-controls" aria-label="Порядок фотографии"><button type="button" data-move-gallery="${i}" data-direction="-1" ${i === 0 ? "disabled" : ""} aria-label="Переместить фото выше" title="Выше">↑</button><button type="button" data-move-gallery="${i}" data-direction="1" ${i === (p.gallery.length - 1) ? "disabled" : ""} aria-label="Переместить фото ниже" title="Ниже">↓</button></div></figure>`).join('') || '<span class="note">Галерея пока пуста.</span>'}</div>`;
    else if (type === 'upload-service') { const services = Array.isArray(state.raw.services) ? state.raw.services : []; control = `<label for="${id}-target">Для какой позиции</label><select id="${id}-target" data-service-target>${services.map((s,i) => `<option value="${i}">${esc(Array.isArray(s) ? s[0] : s.title || `Позиция ${i+1}`)}</option>`).join('') || '<option value="">Сначала добавьте позиции выше</option>'}</select><input id="${id}" type="file" accept="image/jpeg,image/png,image/webp,image/gif,image/avif" data-upload="service"><div class="media-preview media-preview--grid">${services.map((s,i) => { const src = Array.isArray(s) ? s[3] : s.image; return src ? `<figure><img src="${esc(src)}" alt=""><figcaption>${esc(Array.isArray(s) ? s[0] : s.title || `Позиция ${i+1}`)}</figcaption><label>ALT-текст <input type="text" data-service-alt="${i}" value="${esc(Array.isArray(s) ? s[4] || '' : s.alt || '')}" placeholder="Что изображено на фото"></label><button type="button" data-remove-image="service:${i}">Удалить</button>${state.raw.imageArtDirection?.mobileSources?.services?.[i] ? `<div class="mobile-hero-asset"><img src="${esc(state.raw.imageArtDirection.mobileSources.services[i])}" alt=""><span>Мобильная фотография</span><button type="button" data-remove-image="service-mobile:${i}">Удалить мобильное фото</button></div>` : `<label class="mobile-hero-upload">Отдельное фото для телефона <input type="file" accept="image/jpeg,image/png,image/webp,image/gif,image/avif" data-upload="service-mobile" data-image-index="${i}"></label>`}${cropEditor("services", i, src)}</figure>` : ''; }).join('') || '<span class="note">Пока нет фотографий товаров и услуг.</span>'}</div>`; }
    else {
      const value = path.startsWith('contacts.') ? (get(path) || p.contacts[path.slice('contacts.'.length)]) : get(path);
      control = `<input id="${id}" data-path="${path}" value="${esc(value)}"${d}>`;
    }
    return `<div class="field"><label for="${id}">${label}</label>${control}${small}</div>`;
  }).join('')}</div></details>`).join('');
  // Раскрытые группы и прокрутка сохраняются: пересборка после перестановки не должна сворачивать панель.
  const openGroups = new Set([...$('#form').querySelectorAll('details.group[open]>summary')].map(n => n.textContent));
  const scrollTop = $('#form').scrollTop;
  const pagesOpen = $('#form .site-pages')?.open;
  $('#form').innerHTML = html;
  const panel = $('#form .site-pages');
  panel.open = Boolean(pagesOpen);
  panel.addEventListener('input', event => event.stopPropagation());
  panel.addEventListener('change', event => event.stopPropagation());
  const mountPages = () => mountSitePageManager(panel, {
    session:pageSession(state.raw),
    readDraft:() => pageDraft(state.raw),
    createPageDraft:title => ({title:title || 'Новая страница',niche:state.raw.niche}),
    onChange:snapshot => {
      const next = projectFromPages(snapshot,state.raw);
      document.dispatchEvent(new Event('uds-project-changed'));
      load(next,'Страницы обновлены');
      $('#form .site-pages select').focus();
    }
  });
  if (panel.open) mountPages();
  else panel.addEventListener('toggle', () => { if (panel.open) mountPages(); }, {once:true});
  enhanceVisualOptionControls();
  if (openGroups.size) $('#form').querySelectorAll('details.group').forEach(d => { if (openGroups.has(d.querySelector('summary').textContent)) d.open = true; });
  $('#form [data-editor-category]').value = editorSectionFilter;
  applyEditorNavigation();
  $('#form').scrollTop = scrollTop;
}

// ---------- Генерация и отображение ----------
const registry = () => state.library.map(l => l.entry);

function updateChangePreviewButton() {
  const button = $('#change-preview');
  if (!button) return;
  if (!storedDesignPreviewChecked) {
    storedDesignPreviewChecked = true;
    try {
      const preview = JSON.parse(localStorage.getItem(PREVIEW_STORE) || 'null');
      storedDesignPreviewAvailable = Boolean(preview?.beforeHtml && preview?.afterHtml && preview.projectId === state.raw.id);
      storedDesignPreviewProjectId = storedDesignPreviewAvailable ? preview.projectId : '';
    } catch { storedDesignPreviewAvailable = false; }
  }
  const available = Boolean(pendingDesignPreview?.projectId === state.raw.id
    || (storedDesignPreviewAvailable && storedDesignPreviewProjectId === state.raw.id));
  button.disabled = !available;
  button.title = available ? 'Открыть сравнение в отдельной вкладке' : 'Сначала внесите изменение в текущий проект';
}
function run(saveChanges = true) {
  const previousResult = result;
  const previousRaw = lastRenderedRaw;
  let changedPreview = null;
  pendingCanvasFrameScroll = previousResult?.project.id === state.raw.id
    ? readCanvasFrameScroll()
    : null;
  const nextResult = generate(state.raw, { registry: registry() });
  if (previousResult && previousRaw && previousResult.project.id === nextResult.project.id && previousResult.html !== nextResult.html) {
    // Keep comparison snapshots in memory while editing. Serializing two complete
    // HTML documents (often containing embedded photos) into localStorage here
    // blocks wheel input and the editor's main thread after every visual change.
    changedPreview = {
      version: 1, projectId: nextResult.project.id,
      projectName: nextResult.project.brand || nextResult.project.niche || 'Проект',
      changedAt: new Date().toISOString(),
      beforeHtml: previousResult.html, afterHtml: nextResult.html,
      beforeRaw: previousRaw,
      concept: nextResult.concept
    };
  }
  result = nextResult;
  if (previousResult && previousResult.project.id !== result.project.id) {
    document.dispatchEvent(new Event('uds-project-changed'));
  }
  lastRenderedRaw = JSON.parse(JSON.stringify(state.raw));
  if (changedPreview) pendingDesignPreview = { ...changedPreview, afterRaw: lastRenderedRaw };
  const primaryReady=result.primary?.status==='ready';
  $('#frame').srcdoc = primaryReady ? result.html : previewHtml(result.html);
  const primaryStatus=$('#primary-design-status');
  primaryStatus.hidden=result.primary?.status==='none';
  primaryStatus.textContent=primaryReady?'Индивидуальный AI-дизайн · основной предпросмотр и HTML-экспорт. Проверяйте замечания аудита перед публикацией.':'AI-дизайн не соответствует текущим данным или недоступен. Отображается базовый проект; сохранённая композиция не удалена.';
  $('#primary-design-edit').hidden=!primaryReady;
  $('#arrange-toggle').disabled=primaryReady;
  $('#arrange-toggle').title=primaryReady?'Редактор базовой страницы недоступен для AI-композиции':'Перетаскивать, выбирать и менять элементы на странице';
  const refreshEffects = $('#preview-quick-actions [data-refresh-effects]');
  refreshEffects.disabled = primaryReady || !canRefreshEffects();
  for(const button of $('#preview-quick-actions').querySelectorAll('[data-refresh-design],[data-compare-design]'))button.disabled=primaryReady;
  refreshEffects.title = primaryReady?'Эффекты AI-композиции меняются в AI-редакторе':refreshEffects.disabled
    ? 'Переключите режим эффектов на «Авто» или «Смешанный»'
    : 'Обновить автоматически подобранные эффекты';
  $('#preview-quick-actions [data-demo-ack]').hidden = !state.raw.demoContent;
  renderSpec(); renderConcept(); renderAudit(); renderProduction(); renderRegistry();
  renderPublishManager();
  updateChangePreviewButton();
  syncPrimaryEditor();
  if (saveChanges) schedulePersist();
}

// ---------- Publish Manager: local deployment history only ---------- 
const PUBLISH_HISTORY_KEY = 'uds:publish-history:v1';
const PUBLISH_SETTINGS_KEY = 'uds:publish:v1';
let publishFilter = 'all';
function publishEscape(value) {
  return String(value ?? '').replace(/[&<>"']/g, ch => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
}
function readPublishHistory() {
  try {
    const value = JSON.parse(localStorage.getItem(PUBLISH_HISTORY_KEY) || '[]');
    return Array.isArray(value) ? value.filter(item => item && typeof item === 'object' && typeof item.url === 'string') : [];
  } catch { return []; }
}
function writePublishHistory(items) {
  try { localStorage.setItem(PUBLISH_HISTORY_KEY, JSON.stringify(items.slice(0, 50))); return true; }
  catch { toast('Не удалось сохранить историю публикаций в этом браузере.'); return false; }
}
function validPublishUrl(value) {
  try {
    const url = new URL(String(value || '').trim());
    if (url.protocol !== 'https:' || !url.hostname || url.username || url.password || url.hostname === 'localhost' || url.hostname.endsWith('.localhost')) return null;
    return url.href;
  } catch { return null; }
}
function publishKind(item) {
  let host = '';
  try { host = new URL(item.url).hostname.toLowerCase(); } catch {}
  if (host.endsWith('.pages.dev')) return item.branch === 'production' ? 'production' : 'preview';
  return 'domain';
}
function renderPublishManager() {
  const host = $('#view-publish');
  if (!host || !result) return;
  let settings = {};
  try { settings = JSON.parse(localStorage.getItem(PUBLISH_SETTINGS_KEY) || '{}') || {}; } catch {}
  const projectName = String(settings.projectName || result.project.id || '').toLowerCase();
  const branch = String(settings.branch || 'production');
  const safeName = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(projectName);
  const safeBranch = /^[A-Za-z0-9][A-Za-z0-9._/-]{0,99}$/.test(branch) && !branch.includes('..') && !branch.endsWith('/') && !branch.endsWith('.');
  const ready = Boolean(result.html && result.audit?.ok && safeName && safeBranch);
  const history = readPublishHistory();
  const shown = history.filter(item => publishFilter === 'all' || publishKind(item) === publishFilter);
  const stats = {all:history.length,production:0,preview:0,domain:0};
  history.forEach(item => stats[publishKind(item)]++);
  const rows = shown.map(item => {
    const kind = publishKind(item);
    const label = kind === 'production' ? 'Production' : kind === 'preview' ? 'Preview' : 'Собственный домен';
    const status = item.checkState === 'reachable' ? 'Доступен · HTTP ' + item.httpStatus
      : item.checkState === 'http-error' ? 'HTTP-ошибка · ' + item.httpStatus
      : item.checkState === 'blocked' ? 'Ответ не прочитан (CORS / сеть)' : 'Проверка не выполнялась';
    return '<article class="pm-history-item"><div class="pm-history-meta"><b>' + publishEscape(item.projectName || 'Проект') + ' · ' + label + '</b><small>' + publishEscape(item.branch || '—') + ' · ' + publishEscape(new Date(item.createdAt).toLocaleString('ru-RU')) + '</small><a href="' + publishEscape(item.url) + '" target="_blank" rel="noopener noreferrer">' + publishEscape(item.url) + '</a><small>' + publishEscape(status) + (item.checkedAt ? ' · ' + publishEscape(new Date(item.checkedAt).toLocaleString('ru-RU')) : '') + '</small></div><div class="pm-history-actions"><button type="button" data-pm-check="' + publishEscape(item.id) + '">Проверить</button><button type="button" data-pm-open="' + publishEscape(item.id) + '">Открыть</button><button type="button" data-pm-delete="' + publishEscape(item.id) + '">Удалить</button></div></article>';
  }).join('');
  const command = 'node bin/uds.js deploy uds-project.json --project-name ' + (safeName ? projectName : '<имя-pages-проекта>') + ' --branch ' + (safeBranch ? branch : 'production');
  host.innerHTML = '<section class="publish-manager"><header class="pm-head"><div><span class="pm-eyebrow">PRODUCTION CONTROL</span><h2>Центр публикации</h2><p>Подготовка проекта, проверка аудита и локальная история фактических deployment.</p></div><span class="pm-state ' + (ready ? 'is-ready' : 'is-blocked') + '">' + (ready ? 'Готов к передаче' : 'Требует внимания') + '</span></header>' +
    '<div class="pm-checks"><div><b>' + (result.html ? '✓' : '!') + ' HTML сформирован</b><small>Текущий проект: ' + publishEscape(result.project.id) + '</small></div><div><b>' + (result.audit?.ok ? '✓' : '!') + ' Аудит ' + (result.audit?.ok ? 'пройден' : 'не пройден') + '</b><small>' + (result.audit?.errors?.length || 0) + ' ошибок · ' + (result.audit?.warnings?.length || 0) + ' предупреждений</small></div></div>' +
    '<div class="pm-settings"><label>Cloudflare Pages project name<input id="pm-project-name" value="' + publishEscape(projectName) + '" maxlength="63" autocomplete="off"></label><label>Ветка deployment<select id="pm-branch"><option value="production"' + (branch === 'production' ? ' selected' : '') + '>production</option><option value="preview/review"' + (branch === 'preview/review' ? ' selected' : '') + '>preview/review</option><option value="preview/staging"' + (branch === 'preview/staging' ? ' selected' : '') + '>preview/staging</option></select></label></div>' +
    '<div class="pm-actions"><button type="button" id="pm-save-settings">Сохранить настройки</button><button type="button" id="pm-download-json">Скачать JSON проекта</button><button type="button" id="pm-download-html">Скачать HTML</button><button type="button" id="pm-download-zip">Скачать ZIP сайта</button><button type="button" id="pm-copy-command" ' + (ready ? '' : 'disabled') + '>Копировать команду</button></div>' +
    '<div class="pm-command"><b>Команда для локального терминала</b><code>' + publishEscape(command) + '</code><p>Скачайте JSON под именем <code>uds-project.json</code>, поместите его в корень локальной копии репозитория. Нужны Node.js 20+, созданный Pages project и авторизация <code>npx wrangler login</code>. Команда остановится, если аудит проекта не пройден.</p></div>' +
    '<p class="pm-note">Панель не подключается к Cloudflare и не публикует сайт сама. URL можно добавить в историю только после успешного завершения Wrangler и отдельного подтверждения ниже. История хранится только в localStorage этого браузера.</p>' +
    '<section class="pm-history"><h3>История публикаций</h3><p>До 50 записей. Проверка URL выполняется из браузера; CORS и сетевые ограничения отображаются как «ответ не прочитан», а не как отказ сайта.</p>' +
    '<form id="pm-record-form" class="pm-record"><label>Фактический HTTPS URL из вывода Wrangler<input id="pm-deployment-url" type="url" placeholder="https://project.pages.dev/" required></label><label class="pm-confirm"><input id="pm-confirm-success" type="checkbox" required> Я проверил успешное завершение Wrangler и открыл этот deployment.</label><button type="submit">Зафиксировать deployment</button></form>' +
    '<div class="pm-stats">' + [['all','Все'],['production','Production'],['preview','Preview'],['domain','Домены']].map(([key,label])=>'<button type="button" data-pm-filter="' + key + '" aria-pressed="' + (publishFilter === key) + '">' + label + ' · ' + stats[key] + '</button>').join('') + '</div>' +
    '<div class="pm-history-list">' + (rows || '<p class="pm-empty">' + (history.length ? 'В этой категории пока нет записей.' : 'История пока пуста.') + '</p>') + '</div></section></section>';
}
$('#view-publish')?.addEventListener('click', async event => {
  const button = event.target.closest('button');
  if (!button) return;
  if (button.dataset.pmFilter) { publishFilter = button.dataset.pmFilter; renderPublishManager(); return; }
  if (button.id === 'pm-save-settings') {
    const projectName = String($('#pm-project-name')?.value || '').trim().toLowerCase();
    const branch = String($('#pm-branch')?.value || 'production');
    if (!/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(projectName)) return toast('Укажите корректное имя Pages project: строчные латинские буквы, цифры и дефисы.');
    if (!/^[A-Za-z0-9][A-Za-z0-9._/-]{0,99}$/.test(branch) || branch.includes('..') || branch.endsWith('/') || branch.endsWith('.')) return toast('Некорректное имя ветки.');
    try { localStorage.setItem(PUBLISH_SETTINGS_KEY, JSON.stringify({projectName,branch})); }
    catch { return toast('Не удалось сохранить настройки публикации: хранилище браузера недоступно или переполнено.'); }
    renderPublishManager(); toast('Настройки публикации сохранены в этом браузере.'); return;
  }
  if (button.id === 'pm-download-json') {
    const exported = {...(result.exported || result.project), __udsAnalysis: currentAnalysis() ? {data:currentAnalysis()} : null};
    download('uds-project.json', JSON.stringify(exported,null,2)+'\n', 'application/json'); return;
  }
  if (button.id === 'pm-download-zip') {
    try {
      renderPendingChanges();
      const files = {'index.html': result.html};
      const pages = state.raw.sitePages ? pageSession(state.raw).snapshot().pages : null;
      const home = pages ? pages.find(page => page.path === '/').project : state.raw;
      const configured = String(home.canonicalUrl || '').trim();
      let origin;
      if (configured) {
        const url = new URL(configured);
        if (url.protocol !== 'https:' || url.pathname !== '/' || url.search || url.hash || url.username || url.password) throw new Error('Для ZIP главной страницы укажите корневой HTTPS-адрес сайта.');
        origin = url.origin;
        if (!pages) Object.assign(files, createSeoArtifacts({origin: url.origin}).files);
      }
      if (pages) {
        const site = generateMultipageSite({origin,pages},{registry:registry()});
        download((result.project.id || 'site') + '.zip',createSiteZip(site.files),'application/zip');
        if (!site.ok) {
          const report = document.createElement('div');
          report.setAttribute('role','status');
          report.textContent = 'ZIP скачан. Страниц с ошибками аудита: ' + site.pages.filter(page=>!page.audit.ok).length;
          for (const issue of site.linkIssues) {
            const row = document.createElement('p');
            row.textContent = issue.path + ' — ' + (issue.href || 'Размер страницы превышает лимит проверки');
            report.append(row);
          }
          report.className = 'pm-note site-link-report';
          $('#view-publish .site-link-report')?.remove();
          button.closest('.pm-actions').after(report);
          toast('ZIP скачан. Проверьте отчёт под кнопкой экспорта.');
        }
        return;
      }
      download((result.project.id || 'site') + '.zip', createSiteZip(files), 'application/zip');
      if (!result.audit.ok) toast('ZIP скачан, но аудит сайта не пройден.');
    } catch (error) { toast('Не удалось создать ZIP: ' + error.message); }
    return;
  }
  if (button.id === 'pm-download-html') { download((result.project.id || 'site')+'.html',result.html,'text/html'); toast(exportDepthStatus(result.html)); return; }
  if (button.id === 'pm-copy-command') {
    const name = String($('#pm-project-name')?.value || '').trim().toLowerCase();
    const branch = String($('#pm-branch')?.value || 'production');
    if (!result.audit?.ok || !/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(name)) return toast('Сначала исправьте ошибки аудита и имя Pages project.');
    const command = 'node bin/uds.js deploy uds-project.json --project-name ' + name + ' --branch ' + branch;
    try { await navigator.clipboard.writeText(command); toast('Команда публикации скопирована.'); }
    catch { download('publish-command.txt',command+'\n','text/plain'); toast('Буфер обмена недоступен — команда скачана.'); }
    return;
  }
  const id = button.dataset.pmDelete || button.dataset.pmOpen || button.dataset.pmCheck;
  if (id) {
    const items = readPublishHistory(), item = items.find(entry => entry.id === id);
    if (!item) return;
    if (button.dataset.pmDelete) { writePublishHistory(items.filter(entry => entry.id !== id)); renderPublishManager(); return; }
    if (button.dataset.pmOpen) { window.open(item.url,'_blank','noopener,noreferrer'); return; }
    if (button.dataset.pmCheck) {
      button.disabled = true; button.textContent = 'Проверяю…';
      let state = 'blocked', status = null;
      const check = async method => {
        const controller = new AbortController(), timeout = setTimeout(()=>controller.abort(),9000);
        try { return await fetch(item.url,{method,mode:'cors',cache:'no-store',redirect:'follow',signal:controller.signal}); }
        finally { clearTimeout(timeout); }
      };
      try {
        let response = await check('HEAD');
        if (response.status === 405 || response.status === 501) response = await check('GET');
        status = response.status; state = response.ok ? 'reachable' : 'http-error';
      } catch { state = 'blocked'; }
      const latest = readPublishHistory().map(entry => entry.id === id ? {...entry,checkState:state,httpStatus:status,checkedAt:new Date().toISOString()} : entry);
      writePublishHistory(latest); renderPublishManager(); return;
    }
  }
});
$('#view-publish')?.addEventListener('submit', event => {
  if (event.target.id !== 'pm-record-form') return;
  event.preventDefault();
  const url = validPublishUrl($('#pm-deployment-url')?.value);
  if (!url) return toast('Укажите корректный HTTPS URL без логина и пароля.');
  if (!$('#pm-confirm-success')?.checked) return toast('Подтвердите успешный deployment в Wrangler.');
  const settings = (()=>{try{return JSON.parse(localStorage.getItem(PUBLISH_SETTINGS_KEY)||'{}')}catch{return {}}})();
  const items = readPublishHistory();
  items.unshift({id:crypto.randomUUID(),projectName:settings.projectName || result.project.brand || result.project.id,projectId:result.project.id,branch:settings.branch || 'production',url,createdAt:new Date().toISOString(),checkState:'unchecked',httpStatus:null,checkedAt:null});
  if (writePublishHistory(items)) { renderPublishManager(); toast('Deployment добавлен в локальную историю.'); }
});

// ---------- ТЗ и анализ ----------
// Анализ хранится вместе с проектом, для которого его сделал автопилот; у проектов из редактора — пусто.
const currentAnalysis = () => {
  if (state.analysis && state.analysis.data) return state.analysis.data;
  // Восстанавливаем анализ из записи реестра, если рабочая сессия была открыта повторно.
  const projectId = result?.project?.id;
  if (!projectId) return null;
  const saved = state.library.find(item => item?.raw && normalizeProject(item.raw).id === projectId && item.analysis);
  return saved?.analysis || null;
};
const CONTENT_FIELD_OPTIONS = [
  ['title','Заголовок первого экрана'],['description','Описание предложения'],['cta','Текст кнопки'],
  ['targetAudience','Целевая аудитория'],['mainOffer','Основное предложение'],['strategySummary','Стратегия'],
  ['aboutTitle','Заголовок «О компании»'],['aboutText','Текст «О компании»'],
  ['servicesTitle','Заголовок услуг'],['servicesIntro','Вступление к услугам'],
  ['advantagesTitle','Заголовок преимуществ'],['processTitle','Заголовок процесса'],
  ['contactTitle','Заголовок контактов'],['contactText','Текст контактов'],
  ['seoTitle','SEO Title'],['seoDescription','SEO Description'],
];
function renderSpec() {
  const a = currentAnalysis();
  const spec = buildSpec(result.project, result.concept, a || {});
  const src = a && a.sources && a.sources.length
    ? `<h2>Источники исследования</h2><ul class="chips-src">${a.sources.map(s => `<li><a href="${esc(s.url)}" target="_blank" rel="noopener">${esc(s.title)}</a></li>`).join('')}</ul>` : '';
  const contentFields = ['brand','niche','title','description','cta','seoTitle','seoDescription','audience','offer','advantages','services','products','steps','faq','reviews','contacts'];
  const contentSnapshot = Object.fromEntries(contentFields.filter(key => result.project[key] !== undefined && result.project[key] !== '').map(key => [key, result.project[key]]));
  const textValues = contentFields.map(key => result.project[key]).flatMap(value => Array.isArray(value) ? value.flat(Infinity) : [value]).filter(value => typeof value === 'string' && value.trim());
  const genericTerms = ['лучший','номер один','уникальный','гарантируем результат','индивидуальный подход'];
  const flags = [];
  if (!String(result.project.title || '').trim()) flags.push('Не заполнен главный заголовок');
  if (String(result.project.title || '').length > 75) flags.push('Главный заголовок длиннее 75 символов');
  if (!String(result.project.description || '').trim()) flags.push('Нет пояснения к предложению');
  if (!String(result.project.cta || '').trim()) flags.push('Не задан текст основного действия');
  if (String(result.project.seoTitle || '').length > 60) flags.push('SEO Title длиннее 60 символов');
  if (String(result.project.seoDescription || '').length > 160) flags.push('SEO Description длиннее 160 символов');
  const foundGeneric = [...new Set(textValues.flatMap(value => genericTerms.filter(term => value.toLowerCase().includes(term))))];
  let selectedEditField = 'title';
  try {
    const savedField = localStorage.getItem('uds:content-edit-field');
    if (CONTENT_FIELD_OPTIONS.some(([key]) => key === savedField)) selectedEditField = savedField;
  } catch {}

  if (foundGeneric.length) flags.push('Проверьте неподтверждённые или шаблонные формулировки: ' + foundGeneric.join(', '));
  contentPrompt = () => {
    const direction = ($('#content-direction')?.value || '').trim();
    return [
      'РОЛЬ: AI Content Director — старший UX-копирайтер и редактор коммерческих сайтов.',
      'ЗАДАЧА: улучшить тексты текущего проекта, не меняя структуру и смысл подтверждённых фактов.',
      'ПРАВИЛА: не выдумывай цены, сроки, отзывы, гарантии, сертификаты, адреса, статистику и преимущества. Не используй пустые превосходные степени. Если данных недостаточно — оставь поле без выдумки и укажи, что нужно уточнить.',
      'Сделай заголовок конкретным, объясни ценность предложения, пиши для указанной аудитории, убери повторы и канцелярит. Сохрани русский язык и адаптируй длину текста под веб-интерфейс.',
      'Верни результат строго JSON с теми же ключами, которые есть во входных данных; не удаляй неизвестные поля. Для каждого изменённого текста добавь краткое обоснование отдельно в поле editorialNotes. Не переписывай массивы изображений и технические настройки.',
      direction ? 'ДОПОЛНИТЕЛЬНОЕ НАПРАВЛЕНИЕ: ' + direction : '',
      'ТЕКУЩИЕ ДАННЫЕ ПРОЕКТА: ' + JSON.stringify(contentSnapshot),
      a ? 'КОНТЕКСТ АНАЛИЗА: ' + JSON.stringify({ audience:a.audience, pains:a.pains, objections:a.objections, positioning:a.positioning, sources:a.sources }) : 'Контекст аудитории и рынка не подтверждён — не выдавай предположения за факты.'
    ].filter(Boolean).join('\n\n');
  };
  $('#view-spec').innerHTML = `
<div class="spec-actions"><button type="button" data-spec="copy">Скопировать ТЗ</button><button type="button" data-spec="md">Скачать ТЗ (.md)</button><button type="button" data-spec="prompt">Скопировать промт для нейросети</button></div>
<p class="note">${a ? (a.source === 'ai' ? 'Тексты и структура подготовлены AI по вашему брифу. Веб-поиск не выполнялся: рыночные данные, конкуренты и частотность ключевых запросов требуют отдельной проверки.' : 'Анализ и тексты собраны локальным автопилотом по знаниям о нише — это стартовая гипотеза. Для исследования в интернете укажите адрес AI-сервера в автопилоте или отдайте промт нейросети.') : 'ТЗ собрано по текущему проекту. Автопилот добавит сюда анализ аудитории, возражения, поводы и ключевые запросы.'}</p>
<section class="content-director" aria-labelledby="content-director-title">
  <div class="content-director__head"><div><span class="eyebrow">AI CONTENT DIRECTOR</span><h2 id="content-director-title">Редактор коммерческих текстов</h2><p class="note">Анализирует заполненность и готовит точное задание для AI. Тексты автоматически не меняются: результат можно проверить перед импортом.</p></div><span class="content-director__mark" aria-hidden="true">✦</span></div>
  <div class="content-director__stats"><div><b>${textValues.length}</b><small>текстовых значений</small></div><div><b>${flags.length}</b><small>замечаний</small></div><div><b>${a?.sources?.length || 0}</b><small>источников анализа</small></div></div>
  <div class="content-quality-review">
    <button type="button" data-content-quality-review>Проверить качество текста и SEO с AI</button>
    <p class="note">Проверка оценит ясность предложения, повторы, CTA и SEO-поля. Тексты не меняются; веб-поиск и проверка частотности запросов не выполняются.</p>
    <div id="content-quality-review-result" class="note" role="status" aria-live="polite"></div>
  </div>
  <ul class="content-director__checks">${flags.length ? flags.map(item => '<li>! ' + esc(item) + '</li>').join('') : '<li class="is-ok">✓ Базовые проверки заполненности пройдены. Это не подтверждает фактическую достоверность текста.</li>'}</ul>
  <label class="content-director__label" for="content-direction">Редакторское направление</label>
  <textarea id="content-direction" rows="3" maxlength="2000" placeholder="Например: спокойный премиальный тон, меньше прилагательных, больше конкретики и пользы для клиента…"></textarea>
  <div class="spec-actions"><button type="button" data-content="copy">Скопировать задание AI</button><button type="button" data-content="download">Скачать задание (.txt)</button></div>
  <div class="content-regenerate">
    <h3>Перегенерация разделов</h3>
    <p class="note">AI изменит только выбранный раздел. Остальные тексты, изображения и настройки проекта останутся нетронутыми. Новый вариант сразу применится; последнее изменение можно отменить.</p>
    <div class="content-regenerate__actions">
      <button type="button" data-regenerate-stage="strategy">Первый экран</button>
      <button type="button" data-regenerate-stage="about">О компании</button>
      <button type="button" data-regenerate-stage="services">Услуги</button>
      <button type="button" data-regenerate-stage="trust">Преимущества и FAQ</button>
      <button type="button" data-regenerate-stage="seo">Контакты и SEO</button>
    </div>
    <p id="content-regenerate-status" class="note" role="status" aria-live="polite"></p>
    <div class="spec-actions"><button type="button" data-content-undo ${contentHistoryForProject().length ? '' : 'disabled'}>Отменить последнюю AI-правку</button></div>
  </div>
  <div class="content-field-editor">
    <h3>Редактирование отдельного текста</h3>
    <p class="note">Выберите поле, при необходимости поправьте исходный текст и запустите одну команду. AI вернёт только новый текст этого поля.</p>
    <label class="content-director__label" for="content-edit-field">Текстовое поле</label>
    <select id="content-edit-field">${CONTENT_FIELD_OPTIONS.map(([key,label]) => '<option value="' + key + '"' + (key === selectedEditField ? ' selected' : '') + '>' + esc(label) + '</option>').join('')}</select>
    <label class="content-director__label" for="content-edit-value">Исходный текст</label>
    <textarea id="content-edit-value" rows="4" maxlength="3000">${esc(result.project[selectedEditField] || '')}</textarea>
    <div class="content-regenerate__actions">
      <button type="button" data-content-edit-action="rewrite">Переписать</button>
      <button type="button" data-content-edit-action="expand">Расширить</button>
      <button type="button" data-content-edit-action="shorten">Сократить</button>
    </div>
    <p id="content-edit-status" class="note" role="status" aria-live="polite"></p>
  </div>
</section>
<pre class="spec">${esc(spec)}</pre>${src}`;
  try { $('#content-direction').value = localStorage.getItem('uds:content-direction') || ''; } catch {}
}
$('#view-spec').addEventListener('input', e => {
  if (e.target.id === 'content-direction') { try { localStorage.setItem('uds:content-direction', e.target.value); } catch {} }
});
$('#view-spec').addEventListener('change', e => {
  if (e.target.id === 'content-edit-field') {
    const field = e.target.value;
    try { localStorage.setItem('uds:content-edit-field', field); } catch {}
    const value = $('#content-edit-value');
    if (value) value.value = String(result?.project?.[field] || '');
  }
});
const CONTENT_HISTORY_KEY = 'uds:content-history:v1';
function contentHistoryForProject() {
  try { return JSON.parse(localStorage.getItem(CONTENT_HISTORY_KEY) || '[]').filter(item => item && item.projectId === state.raw.id).slice(-10); } catch { return []; }
}
function writeContentHistory(items) {
  try {
    const all = JSON.parse(localStorage.getItem(CONTENT_HISTORY_KEY) || '[]').filter(item => item && item.projectId !== state.raw.id);
    localStorage.setItem(CONTENT_HISTORY_KEY, JSON.stringify([...all, ...items].slice(-50)));
  } catch { toast('Не удалось сохранить историю AI-правок в браузере.'); }
}
const STAGE_PROJECT_FIELDS = {
  strategy: ['title','description','cta','targetAudience','mainOffer','visualDirection','strategySummary'],
  about: ['aboutTitle','aboutText'],
  services: ['servicesTitle','servicesIntro','services'],
  trust: ['advantagesTitle','advantages','processTitle','process','faqs'],
  seo: ['contactTitle','contactText','assumptions','marketResearch','researchSources','seoTitle','seoDescription'],
};
const STAGE_ANALYSIS_FIELDS = { seo: ['segments','objections','triggers','keywords','competitors','imagePrompts'] };
function projectContentForStage() {
  const p = result.project;
  return {
    brand:p.brand,niche:p.niche,title:p.title,description:p.description,cta:p.cta,targetAudience:p.targetAudience,
    mainOffer:p.mainOffer,visualDirection:p.visualDirection,strategySummary:p.strategySummary,
    aboutTitle:p.aboutTitle,aboutText:p.aboutText,servicesTitle:p.servicesTitle,servicesIntro:p.servicesIntro,services:p.services,
    advantagesTitle:p.advantagesTitle,advantages:p.advantages,processTitle:p.processTitle,process:p.process,faqs:p.faqs,
    contactTitle:p.contactTitle,contactText:p.contactText,assumptions:p.assumptions,marketResearch:p.marketResearch,
    researchSources:p.researchSources,segments:currentAnalysis()?.segments || [],objections:currentAnalysis()?.objections || [],
    triggers:currentAnalysis()?.triggers || [],keywords:currentAnalysis()?.keywords || [],competitors:currentAnalysis()?.competitors || [],
    seoTitle:p.seoTitle,seoDescription:p.seoDescription,imagePrompts:currentAnalysis()?.imagePrompts || [],
  };
}
async function regenerateProjectStage(stageId) {
  if (!result || !STAGE_PROJECT_FIELDS[stageId]) return;
  const endpoint = ($('#auto-endpoint')?.value || localStorage.getItem('uds:ai-endpoint') || getDefaultAiEndpoint()).trim();
  if (!endpoint) { toast('Сначала укажите адрес AI-сервера в настройках автопилота.'); return; }
  let url;
  try {
    url = new URL(endpoint, location.href);
    if (!/\/api\/generate-landing\/?$/i.test(url.pathname)) throw new Error('Неверный путь Worker');
  } catch { toast('Проверьте адрес AI-сервера: нужен путь /api/generate-landing.'); return; }
  const buttons = [...$('#view-spec').querySelectorAll('[data-regenerate-stage]')];
  const status = $('#content-regenerate-status');
  buttons.forEach(button => { button.disabled = true; });
  if (status) status.textContent = 'AI перегенерирует раздел. Остальные части проекта не меняются…';
  const fields = STAGE_PROJECT_FIELDS[stageId];
  const analysisFields = STAGE_ANALYSIS_FIELDS[stageId] || [];
  const before = Object.fromEntries(fields.map(key => [key, Object.prototype.hasOwnProperty.call(result.project,key) ? result.project[key] : null]));
  const analysisBefore = Object.fromEntries(analysisFields.map(key => [key, Object.prototype.hasOwnProperty.call(currentAnalysis() || {},key) ? currentAnalysis()[key] : null]));
  const started = Date.now();
  try {
    const response = await fetch(url.href, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        niche: result.project.niche, brand: result.project.brand, tier: result.project.tier,
        city: currentAnalysis()?.city || '', details: result.project.mainOffer || '',
        contentStage: stageId, existingLanding: projectContentForStage(),
        editorialDirection: ($('#content-direction')?.value || '').trim(),
      }),
    });
    const payload = await response.json().catch(() => ({}));
    logAi({ kind:'text', label:'AI: ' + (CONTENT_STAGE_LABELS[stageId] || stageId), status:response.ok && payload.content ? 'ok' : 'error',
      error:payload.error || (response.ok ? '' : 'HTTP ' + response.status), ms:payload.durationMs || Date.now() - started,
      model:payload.model || '', tokens:payload.usage?.totalTokens || null, attempts:payload.stage?.attempts || null });
    if (!response.ok || !payload.content) throw new Error(payload.error || 'HTTP ' + response.status);
    const patch = {};
    for (const key of fields) if (Object.prototype.hasOwnProperty.call(payload.content, key)) patch[key] = payload.content[key];
    if (!Object.keys(patch).length) throw new Error('AI не вернул поля выбранного раздела');
    const analysisPatch = Object.fromEntries(analysisFields.filter(key => Object.prototype.hasOwnProperty.call(payload.content,key)).map(key => [key,payload.content[key]]));
    const after = Object.fromEntries(fields.map(key => [key, Object.prototype.hasOwnProperty.call(patch,key) ? patch[key] : before[key]]));
    const history = contentHistoryForProject();
    history.push({ projectId:state.raw.id, stageId, before, after, analysisBefore, at:new Date().toISOString() });
    writeContentHistory(history.slice(-10));
    Object.assign(state.raw, patch);
    if (analysisFields.length && !state.analysis?.data) state.analysis = { projectId: state.raw.id, data: { source: 'ai', niche: state.raw.niche, city: '', tier: state.raw.tier, audience: state.raw.targetAudience || '' } };
    if (analysisFields.length && state.analysis?.data) Object.assign(state.analysis.data, analysisPatch);
    run();
    persist();
    refreshAiUsage();
    toast('Раздел «' + (CONTENT_STAGE_LABELS[stageId] || stageId) + '» обновлён. Остальные разделы сохранены.');
  } catch (error) {
    if (status) status.textContent = 'Не удалось обновить раздел: ' + error.message;
    toast('Ошибка перегенерации: ' + error.message);
  } finally {
    buttons.forEach(button => { button.disabled = false; });
  }
}
const CONTENT_STAGE_LABELS = { strategy:'Первый экран', about:'О компании', services:'Услуги', trust:'Преимущества и FAQ', seo:'Контакты и SEO' };
async function runContentQualityReview() {
  if (!result) return;
  const endpoint = ($('#auto-endpoint')?.value || localStorage.getItem('uds:ai-endpoint') || getDefaultAiEndpoint()).trim();
  const output = $('#content-quality-review-result');
  const button = $('#view-spec').querySelector('[data-content-quality-review]');
  if (!endpoint) { toast('Сначала укажите адрес AI-сервера в настройках автопилота.'); return; }
  let url;
  try {
    url = new URL(endpoint, location.href);
    if (!/\/api\/generate-landing\/?$/i.test(url.pathname)) throw new Error('Неверный путь Worker');
  } catch { toast('Проверьте адрес AI-сервера: нужен путь /api/generate-landing.'); return; }
  if (button) button.disabled = true;
  if (output) output.textContent = 'AI анализирует текст и SEO-поля…';
  const started = Date.now();
  try {
    const response = await fetch(url.href, {
      method:'POST', headers:{'Content-Type':'application/json'},
      body:JSON.stringify({
        niche:result.project.niche, contentQualityReview:true,
        project:projectContentForStage(),
        editorialDirection:($('#content-direction')?.value || '').trim(),
      }),
    });
    const payload = await response.json().catch(() => ({}));
    logAi({ kind:'text', label:'AI: проверка качества контента и SEO', status:response.ok && payload.review ? 'ok' : 'error',
      error:payload.error || (response.ok ? '' : 'HTTP '+response.status), ms:payload.durationMs || Date.now()-started,
      model:payload.model || '', tokens:payload.usage?.totalTokens || null });
    if (!response.ok || !payload.review) throw new Error(payload.error || 'Не удалось получить отчёт');
    const review = payload.review;
    const items = [
      ...(review.findings || []).map(item => ({ priority:item.severity, category:item.category, issue:item.message, recommendation:item.action })),
      ...(review.recommendations || []).map(item => ({ priority:item.priority, category:item.category, issue:item.issue, recommendation:item.recommendation })),
    ];
    if (output) output.innerHTML = '<strong>Оценка контента: '+Number(review.score || 0)+'/100</strong><ul>'+(
      items.length ? items.map(item => '<li><b>'+esc(String(item.priority || ''))+' · '+esc(String(item.category || ''))+'</b>: '+esc(String(item.issue || ''))+'<br><small>'+esc(String(item.recommendation || ''))+'</small></li>').join('')
      : '<li>Существенных замечаний не найдено. Фактическую достоверность всё равно нужно проверить вручную.</li>'
    )+'</ul><small>AI-проверка не меняла проект. Веб-поиск не выполнялся.</small>';
    toast('Проверка качества завершена. Контент не изменён.');
  } catch (error) {
    if (output) output.textContent = 'Не удалось выполнить проверку: '+error.message;
    toast('Ошибка проверки качества: '+error.message);
  } finally {
    if (button) button.disabled = false;
  }
}
async function editProjectField(action) {
  const field = $('#content-edit-field')?.value;
  const currentValue = $('#content-edit-value')?.value || '';
  if (!result || !CONTENT_FIELD_OPTIONS.some(([key]) => key === field)) return;
  const endpoint = ($('#auto-endpoint')?.value || localStorage.getItem('uds:ai-endpoint') || getDefaultAiEndpoint()).trim();
  if (!endpoint) { toast('Сначала укажите адрес AI-сервера в настройках автопилота.'); return; }
  let url;
  try {
    url = new URL(endpoint, location.href);
    if (!/\/api\/generate-landing\/?$/i.test(url.pathname)) throw new Error('Неверный путь Worker');
  } catch { toast('Проверьте адрес AI-сервера: нужен путь /api/generate-landing.'); return; }
  const buttons = [...$('#view-spec').querySelectorAll('[data-content-edit-action]')];
  const status = $('#content-edit-status');
  buttons.forEach(button => { button.disabled = true; });
  if (status) status.textContent = 'AI редактирует выбранный текст…';
  const before = { [field]: Object.prototype.hasOwnProperty.call(result.project,field) ? result.project[field] : null };
  const started = Date.now();
  try {
    const response = await fetch(url.href, {
      method:'POST', headers:{'Content-Type':'application/json'},
      body:JSON.stringify({
        niche:result.project.niche, brand:result.project.brand, tier:result.project.tier,
        contentField:field, editAction:action, currentValue,
        existingLanding:projectContentForStage(),
        editorialDirection:($('#content-direction')?.value || '').trim(),
      }),
    });
    const payload = await response.json().catch(() => ({}));
    logAi({ kind:'text', label:'AI: ' + field + ' (' + action + ')', status:response.ok && typeof payload.value === 'string' ? 'ok' : 'error',
      error:payload.error || (response.ok ? '' : 'HTTP ' + response.status), ms:payload.durationMs || Date.now() - started,
      model:payload.model || '', tokens:payload.usage?.totalTokens || null, attempts:payload.attempts || null });
    if (!response.ok || typeof payload.value !== 'string' || !payload.value.trim()) throw new Error(payload.error || 'AI не вернул новый текст');
    const history = contentHistoryForProject();
    history.push({ projectId:state.raw.id, stageId:'field', field, action, before, after:{[field]:payload.value}, at:new Date().toISOString() });
    writeContentHistory(history.slice(-10));
    state.raw[field] = payload.value;
    run(); persist(); refreshAiUsage();
    toast('Текст обновлён: ' + (CONTENT_FIELD_OPTIONS.find(([key]) => key === field)?.[1] || field) + '. Остальные поля не менялись.');
  } catch (error) {
    if (status) status.textContent = 'Не удалось отредактировать текст: ' + error.message;
    toast('Ошибка AI-редактора: ' + error.message);
  } finally {
    buttons.forEach(button => { button.disabled = false; });
  }
}

$('#view-spec').addEventListener('click', async e => {
  const b = e.target.closest('[data-spec], [data-content], [data-regenerate-stage], [data-content-undo], [data-content-quality-review], [data-content-edit-action]'); if (!b) return;
  if (b.hasAttribute('data-content-quality-review')) { runContentQualityReview(); return; }
  if (b.hasAttribute('data-content-edit-action')) { editProjectField(b.dataset.contentEditAction); return; }
  if (b.hasAttribute('data-regenerate-stage')) { regenerateProjectStage(b.dataset.regenerateStage); return; }
  if (b.hasAttribute('data-content-undo')) {
    const history = contentHistoryForProject();
    const last = history.pop();
    if (!last) return;
    for (const [key,value] of Object.entries(last.before)) { if (value === null) delete state.raw[key]; else state.raw[key] = value; }
    if (last.analysisBefore && state.analysis?.data) {
      for (const [key,value] of Object.entries(last.analysisBefore)) { if (value === null) delete state.analysis.data[key]; else state.analysis.data[key] = value; }
    }
    writeContentHistory(history);
    run(); persist();
    toast('Последняя AI-правка отменена.');
    return;
  }
  const a = currentAnalysis() || {};
  const copy = async (text, ok, file) => { try { await navigator.clipboard.writeText(text); toast(ok); } catch { download(file, text, 'text/plain'); } };
  if (b.dataset.spec === 'copy') copy(buildSpec(result.project, result.concept, a), 'ТЗ скопировано', `${result.project.id}-tz.md`);
  if (b.dataset.spec === 'md') download(`${result.project.id}-tz.md`, buildSpec(result.project, result.concept, a), 'text/markdown');
  if (b.dataset.spec === 'prompt') copy(buildPrompt(result.project, result.concept, a), 'Промт скопирован', `${result.project.id}-prompt.txt`);
  if (b.dataset.content === 'copy') copy(contentPrompt(), 'Задание AI Content Director скопировано', `${result.project.id}-content-director.txt`);
  if (b.dataset.content === 'download') download(`${result.project.id}-content-director.txt`, contentPrompt(), 'text/plain');
});

// ---------- Производство: конвейер, контроль качества и безопасные исправления ----------
const QUALITY_HISTORY = 'uds:quality-history:v1';
function qualityHistory() {
  try { return JSON.parse(localStorage.getItem(QUALITY_HISTORY) || '[]').filter(e => e && e.projectId === state.raw.id).slice(-10); } catch { return []; }
}
function recordQualityHistory(entry) {
  try {
    const all = JSON.parse(localStorage.getItem(QUALITY_HISTORY) || '[]');
    all.push({ ...entry, projectId: state.raw.id, at: new Date().toISOString() });
    localStorage.setItem(QUALITY_HISTORY, JSON.stringify(all.slice(-50)));
  } catch { /* история — удобство, без неё работа продолжается */ }
}
const STAGE_LABEL = { done: 'Готово', attention: 'Нужно внимание', review: 'Есть замечания', input: 'Нужны данные', manual: 'Вручную' };
function renderProduction() {
  const host = $('#view-production');
  if (!host || !result) return;
  const q = qualityReport(result);
  const p = result.project;
  const a = currentAnalysis();
  const photos = [p.images?.hero, ...(p.gallery || []).map(g => g.src), ...(p.services || []).map(s => s.image)].filter(Boolean).length;
  const director = q.findings.filter(f => f.source === 'design-director');
  const fixable = q.findings.filter(f => f.autoFix);
  const kb = Math.round(new TextEncoder().encode(result.html).length / 1024);
  const arch = ARCHETYPES[result.concept.designDNA.primaryArchetype];
  const stages = [
    ['Бриф', p.niche ? 'done' : 'input', p.niche ? `${esc(p.brand || 'Без названия')} · ${esc(p.niche)}` : 'Укажите нишу проекта'],
    ['Анализ', a ? 'done' : 'manual', a ? (a.source === 'ai' ? 'AI-генерация по брифу' : 'Локальный автопилот') : 'Проект из редактора: анализ не запускался. Используйте автопилот.'],
    ['Design DNA', 'done', `${esc(arch.name)} — ${esc(result.concept.homepage.heroComposition)}`],
    ['Визуальный бриф', photos ? 'done' : 'input', photos ? `Фотографий: ${photos}` : 'Фото не загружены: на странице абстрактный мотив. Задание для съёмки — во вкладке «Проверка».'],
    ['HTML', 'done', `Самодостаточная страница, ${kb} КБ. ${exportDepthStatus(result.html)}`],
    ['Аудит', result.audit.errors.length ? 'attention' : result.audit.warnings.length ? 'review' : 'done', `Ошибок: ${result.audit.errors.length}, предупреждений: ${result.audit.warnings.length}`],
    ['Контроль качества', qualityStageStatus(q), `Critical ${q.counts.critical} · High ${q.counts.high} · Medium ${q.counts.medium} · Low ${q.counts.low}`],
    ['Design Director', director.length ? 'attention' : 'done', director.length ? `Рекомендаций: ${director.length}. Применяются только вручную.` : 'Рекомендаций нет'],
    ['Исправления', fixable.length ? 'attention' : 'done', fixable.length ? `Можно исправить автоматически: ${fixable.length}` : 'Автоматически исправлять нечего'],
    ['Экспорт', 'done', 'HTML и JSON проекта доступны'],
    ['Публикация', 'manual', 'Хостинг не подключён: скачайте HTML и загрузите его на свой хостинг. Студия не считает сайт опубликованным.'],
  ];
  const badge = $('#production-badge');
  if (badge) { const n = q.counts.critical + q.counts.high; badge.textContent = n || '✓'; badge.className = 'badge ' + (n ? 'err' : 'ok'); }
  const groups = Object.entries(QUALITY_CATEGORIES).map(([id, label]) => [label, q.byCategory[id]]).filter(([, list]) => list.length);
  const history = qualityHistory();
  host.innerHTML = `<div class="production">
  <div class="production__head"><div><span class="eyebrow">PRODUCTION PIPELINE</span><h2>Производственный конвейер</h2>
    <p class="note">Статусы считаются по текущему проекту. Ориентир качества: ${q.score} из 100 — он нужен для сравнения версий, а не как оценка дизайна.</p></div>
    <div class="production__actions"><button type="button" class="primary" data-production="fix"${fixable.length ? '' : ' disabled'}>Исправить автоматически${fixable.length ? ` (${fixable.length})` : ''}</button><button type="button" data-production="html">Скачать HTML</button><button type="button" data-production="json">Экспорт JSON</button></div></div>
  <ol class="production__stages">${stages.map(([name, st, detail]) => `<li class="is-${st}"><b>${name}</b><span class="production__state">${STAGE_LABEL[st]}</span><small>${detail}</small></li>`).join('')}</ol>
  <h3>Замечания по направлениям</h3>
  ${groups.length ? groups.map(([label, list]) => `<section class="production__group"><h4>${esc(label)} <span class="note">${list.length}</span></h4><ul>${list.map(f => `<li><span class="sev sev--${f.severity}">${SEVERITY_LABELS[f.severity]}</span><span>${esc(f.message)}${f.action ? `<br><small class="note">${esc(f.action)}</small>` : ''}</span>${f.autoFix ? '<em class="production__auto">исправится автоматически</em>' : ''}</li>`).join('')}</ul></section>`).join('') : '<p class="summary ok">Замечаний нет.</p>'}
  <h3>История проверок</h3>
  ${history.length ? `<ul class="production__history">${history.slice().reverse().map(h => `<li>${new Date(h.at).toLocaleString('ru-RU')}: ${esc(h.text)}</li>`).join('')}</ul>` : '<p class="note">Автоисправления ещё не запускались.</p>'}
</div>`;
}
$('#view-production').addEventListener('click', e => {
  const b = e.target.closest('[data-production]'); if (!b || b.disabled) return;
  if (b.dataset.production === 'html') { $('#download').click(); return; }
  if (b.dataset.production === 'json') { $('#export').click(); return; }
  // Безопасные исправления с повторной проверкой: не больше двух проходов, остановка, если менять нечего.
  const r = fixAndRecheck(state.raw, raw => generate(raw, { registry: registry() }), { maxPasses: 2 });
  if (!r.passes.length) { toast('Автоматически исправлять нечего'); return; }
  const fields = [...new Set(r.passes.flatMap(x => x.applied.flatMap(a => a.fields)))];
  const text = `исправлено полей: ${fields.join(', ')}; замечаний было ${r.before.findings.length}, стало ${r.after.findings.length}`;
  recordQualityHistory({ text, before: r.before.counts, after: r.after.counts });
  load(r.project, `Исправлено автоматически: ${fields.join(', ')}. Повторная проверка: было ${r.before.findings.length}, стало ${r.after.findings.length}.`);
  selectTab($('#tab-production'));
});

// ---------- Библиотека шаблонов в автопилоте ----------
function readTemplateLibrary() {
  try { return normalizeLibrary(JSON.parse(localStorage.getItem(LIBRARY_KEY) || '[]')); } catch { return []; }
}
function renderLibraryHint() {
  const hint = $('#auto-library-h'); if (!hint) return;
  const mode = $('#auto-library').value;
  const library = mode === 'off' ? [] : readTemplateLibrary();
  const filled = library.filter(t => t.status !== 'source-saved');
  const select = $('#auto-library-profile');
  const field = $('#auto-library-profile-field');
  const savedId = (() => { try { return localStorage.getItem('uds:selected-template-profile') || ''; } catch { return ''; } })();
  const selectedId = select.value || savedId;
  select.innerHTML = '<option value="">Выберите профиль</option>' + filled.map(t => '<option value="' + esc(t.id) + '">' + esc(t.name) + ' · ' + esc(t.category) + '</option>').join('');
  if (filled.some(t => t.id === selectedId)) select.value = selectedId;
  field.hidden = mode !== 'specific';
  select.disabled = !filled.length;
  const link = '<a href="templates.html">Открыть библиотеку</a>';
  if (mode === 'off') hint.innerHTML = 'Студия создаст дизайн по вашему брифу без профилей библиотеки. ' + link;
  else if (mode === 'specific') {
    const selected = filled.find(t => t.id === select.value);
    hint.innerHTML = selected ? 'Будут переосмыслены структурные и UX-принципы профиля «' + esc(selected.name) + '»; композиция страницы останется самостоятельной. ' + link
      : filled.length ? 'Выберите заполненный профиль для генерации. ' + link : 'Сначала добавьте и заполните профиль в библиотеке. ' + link;
  } else hint.innerHTML = filled.length ? 'Профили используются один раз. Заполненных профилей: ' + filled.length + '. Движок выберет подходящие и переосмыслит их принципы. ' + link
    : 'В библиотеке пока нет заполненных профилей. ' + link;
}
// Library consent applies to one generation, never to the next project.
function resetDesignSource() {
  $('#auto-library').value = 'off';
  renderLibraryHint();
}
$('#auto-library').addEventListener('change', renderLibraryHint);
$('#auto-library-profile').addEventListener('change', () => { try { localStorage.setItem('uds:selected-template-profile', $('#auto-library-profile').value); } catch {} renderLibraryHint(); });
window.addEventListener('storage', e => { if (e.key === LIBRARY_KEY) renderLibraryHint(); });
window.addEventListener('pageshow', resetDesignSource);
resetDesignSource();

// ---------- Автопилот ----------
// Maximum is the strongest existing generation tier; keep legacy project data unchanged.
const MAX_GENERATION_TIER = 'luxury';
try {
  $('#auto-endpoint').value = localStorage.getItem('uds:ai-endpoint') || getDefaultAiEndpoint();
  $('#auto-prompt').value = localStorage.getItem('uds:custom-prompt') || '';
  $('#auto-prompt-mode').value = localStorage.getItem('uds:custom-prompt-mode') === 'replace' ? 'replace' : 'append';
  if ($('#auto-prompt').value) $('#auto-prompt-box').open = true;
} catch { /* нет хранилища */ }
$('#auto').addEventListener('submit', async e => {
  e.preventDefault();
  if ($('#auto-go').disabled) return;
  userStartedProject = true;
  const input = {
    niche: $('#auto-niche').value.trim(), tier: MAX_GENERATION_TIER, brand: $('#auto-brand').value.trim(), city: $('#auto-city').value.trim(),
    surfaceDepth: resolveSurfaceDepth($('#auto-surface-depth')?.value),
    details: $('#auto-details').value.trim(), mainOffer: $('#auto-offer').value.trim(), targetAudience: $('#auto-audience').value.trim(),
    services: $('#auto-services').value.trim(), email: $('#auto-email').value.trim(), phone: $('#auto-phone').value.trim(),
    customPrompt: $('#auto-prompt').value.trim().slice(0, 8000), customPromptMode: $('#auto-prompt-mode').value,
  };
  if (!input.niche) return $('#auto-niche').focus();
  const mode = $('#auto-library').value;
  const libraryMode = ['specific','auto'].includes(mode) ? mode : 'off';
  const library = libraryMode === 'off' ? [] : readTemplateLibrary();
  const profileId = $('#auto-library-profile').value;
  if (libraryMode === 'specific' && !profileId) {
    $('#auto-status').textContent = 'Выберите конкретный заполненный профиль или добавьте его в библиотеку.';
    $('#auto-library-profile').focus();
    return;
  }
  const references = libraryMode === 'off' ? [] : referencesFor(library, input, libraryMode === 'specific' ? { profileId } : undefined);
  if (libraryMode === 'specific' && !references.length) {
    $('#auto-status').textContent = 'Выбранный профиль пуст или уже удалён. Обновите список и выберите заполненный профиль.';
    renderLibraryHint();
    $('#auto-library-profile').focus();
    return;
  }
  if (references.length) input.designReferences = references;
  resetDesignSource();
  const endpoint = $('#auto-endpoint').value.trim();
  try {
    localStorage.setItem('uds:ai-endpoint', endpoint);
    localStorage.setItem('uds:custom-prompt', input.customPrompt);
    localStorage.setItem('uds:custom-prompt-mode', input.customPromptMode);
  } catch { /* нет хранилища */ }
  const setAutoStatus = value => { const node = $('#auto-status'); if (node) node.textContent = value; };
  const setAutoProgress = (percent, stage, detail = '') => {
    const root = $('#auto-progress'), bar = $('#auto-progress-bar');
    const value = $('#auto-progress-value'), label = $('#auto-progress-stage');
    const extra = $('#auto-progress-detail');
    if (!root || !bar || !value || !label) return;
    root.hidden = false;
    const safe = Math.max(0, Math.min(100, Math.round(percent)));
    bar.style.width = safe + '%';
    const track = root.querySelector('[role="progressbar"]');
    if (track) track.setAttribute('aria-valuenow', String(safe));
    value.textContent = safe + '%';
    label.textContent = stage;
    if (extra) extra.textContent = detail;
    root.dataset.state = safe >= 100 ? (/предупреждения/i.test(stage) ? 'warning' : 'complete') : 'running';
  };
  const go = $('#auto-go');
  go.disabled = true;
  generationTracker.start();
  setAutoProgress(3, 'Подготовка проекта', 'Проверяем бриф и параметры генерации');
  renderContentQaReview(null); // Не показываем результаты предыдущей генерации во время новой.
  let draft = null, note = '';
  const onlineGeneration = endpoint && navigator.onLine !== false;
  if (onlineGeneration) {
    generationTracker.mark('stage','content');
    setAutoStatus('AI формирует тексты и структуру проекта по вашему брифу. Не закрывайте вкладку.');
    setAutoProgress(12, 'AI формирует тексты и структуру', 'Отправляем бриф в Cloudflare Workers AI');
    try {
      // В append-режиме пользовательская инструкция передаётся отдельно: иначе длинный промт
      // обрезал её по лимиту studioPrompt. Worker добавит её к брифу после контекста студии.
      const promptInput = input.customPromptMode === 'append' && input.customPrompt
        ? { ...input, customPrompt: '' }
        : input;
      const contentBrief = autopilot(promptInput, { registry: registry(), forWorker: true });
      const studioPrompt = contentBrief.prompt.slice(0, 16000);
      // Передаём только данные, которые Worker действительно использует; большие локальные объекты
      // из полного input не нужны. customPrompt отдельно нужен Worker, если его нет в studioPrompt.
      const aiPayload = {
        niche: input.niche,
        brand: input.brand,
        city: input.city,
        tier: input.tier,
        details: input.details.length > 2000
          ? input.details.slice(0, 1999).replace(/\s+\S*$/, '').trim() + '…'
          : input.details,
        mainOffer: input.mainOffer,
        targetAudience: input.targetAudience,
        services: input.services,
        studioPrompt,
        customPrompt: input.customPrompt || '',
        customPromptMode: input.customPromptMode || 'append',
        contentEngine: 'auto',
      };
      const aiStarted = Date.now();
      // Пока сервер пишет тексты (обычно 20–40 с), шкала движется и показывает прошедшее время, а не стоит на 12%.
      const aiTicker = setInterval(() => {
        const seconds = Math.round((Date.now() - aiStarted) / 1000);
        setAutoProgress(Math.min(45, 12 + seconds * 0.8), 'AI пишет тексты и структуру', 'Прошло ' + seconds + ' с · обычно 20–40 с');
      }, 1000);
      let res, body;
      try {
        // Повторяем только временные сбои сети, 429 и 5xx; не повторяем ошибки валидации 4xx.
        for (let attempt = 0; attempt < 2; attempt++) {
          const controller = new AbortController();
          // Генерация текста идёт 20–60 с, а с запасным поэтапным режимом — до нескольких минут: не обрываем её раньше.
          const timeout = setTimeout(() => controller.abort(), 240_000);
          try {
            res = await fetch(endpoint, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(aiPayload), signal: controller.signal });
            body = await res.json().catch(() => ({}));
          } catch (error) {
            if (attempt === 1) throw error;
            generationTracker.mark('retry','content',{attempt:2});
            setAutoStatus('Сетевая ошибка AI-сервера. Повторяем запрос…');
            await new Promise(resolve => setTimeout(resolve, 2_000));
            continue;
          } finally { clearTimeout(timeout); }
          if (res.ok || (res.status < 500 && res.status !== 429) || attempt === 1) break;
          generationTracker.mark('retry','content',{attempt:attempt+2,httpStatus:res.status});
          const retryAfter = Number(res.headers.get('Retry-After'));
          const delay = res.status === 429 ? (Number.isFinite(retryAfter) && retryAfter > 0 ? retryAfter * 1000 : 60_000) : 2_000;
          setAutoStatus(res.status === 429 ? 'AI-сервер ограничил частоту запросов. Повторяем через минуту…' : 'Временная ошибка AI-сервера. Повторяем запрос…');
          await new Promise(resolve => setTimeout(resolve, delay));
        }
        clearInterval(aiTicker);
      } catch (error) {
        clearInterval(aiTicker); logAi({ kind: 'text', label: 'Тексты сайта: ' + input.niche, status: 'error', error: 'сеть: ' + error.message, ms: Date.now() - aiStarted }); throw error; }
      generationTracker.mark('server-call','content',{tokens:body.usage?.totalTokens,httpStatus:res.status});
      logAi({ kind: 'text', label: 'Тексты сайта: ' + input.niche, status: res.ok && body.landing && body.generation?.status === 'completed' ? 'ok' : 'error', error: body.error || (body.generation?.status === 'partial' ? 'Частичная генерация: ' + (body.generation.failedStage || 'этап не завершён') : res.ok ? '' : 'HTTP ' + res.status), ms: body.durationMs || Date.now() - aiStarted, model: body.model || '', tokens: body.usage?.totalTokens || null, attempts: body.attempts || body.generation?.stages?.reduce((n, stage) => n + (stage.attempts || 0), 0) || null, route: body.route || '', provider: body.provider || '' });
      if (!res.ok || !body.landing) generationTracker.mark('error','content',{kind:'http-error',httpStatus:res.status});
      if (!res.ok || !body.landing) throw new Error(body.error || `сервер ответил ${res.status}`);
      setAutoProgress(48, 'AI подготовил ответ', 'Проверяем тексты: полнота, штампы и неподтверждённые обещания');
      draft = fromAiLanding(body.landing, {
        ...input,
        plannedSectionIds: contentBrief.concept.homepage.sections.map(section => section.id),
      });
      const contentReview = reviewGeneratedContent({ ...body.landing, ...draft.project }, {
        sectionIds: contentBrief.concept.homepage.sections.map(section => section.id),
        forWorker: true,
      });
      renderContentQaReview(contentReview);
      refreshAiUsage();
      note = body.generation?.status === 'partial'
        ? `AI создал основную часть сайта, но этап «${body.generation.failedStage}» не завершён. Готовые разделы включены в проект; недостающий этап можно будет повторить отдельно.`
        : `Готово: AI сформировал тексты и структуру проекта по вашему брифу.`;
    } catch (err) {
      generationTracker.mark('error','transport',{kind:'response-unavailable'});
      note = `AI-сервер недоступен (${err.message}). Собрал сайт локальным автопилотом без интернета.`;
      setAutoProgress(35, 'Переключение на локальный режим', 'AI недоступен — продолжаем без сервера');
    }
  }
  if (!draft) {
    generationTracker.mark('stage','local');
    setAutoProgress(52, 'Локальная сборка проекта', 'Формируем структуру и контент');
    const local = autopilot(input, { registry: registry() });
    draft = { project: local.project, analysis: local.analysis };
    renderContentQaReview(reviewGeneratedContent(local.project, {
      sectionIds: local.concept.homepage.sections.map(section => section.id),
    }));
    if (!note) note = 'Готово: сайт собран локальным автопилотом. Тексты — стартовая гипотеза, проверьте вкладку «ТЗ и анализ».';
  }
  note += references.length ? ' Учтены профили библиотеки: ' + references.map(r => '«' + r.name + '»').join(', ') + '.' : ' Собственная генерация без профилей библиотеки.';
  setAutoProgress(58, 'Сборка сайта', 'Подготавливаем предпросмотр, SEO и проверку качества');
  state.analysis = { projectId: draft.project.id, data: draft.analysis };
  load(draft.project);
  const generatedProjectId=result.project.id;
  if (onlineGeneration) {
    generationTracker.mark('stage','photos');
    setAutoStatus(note + ' Подготавливаю фотографии для сайта…');
    setAutoProgress(65, 'Генерация изображений', 'Подготавливаем визуальные материалы');
    try {
      const images = await requestProjectImages(endpoint, draft.project.id, (done, total, subject) => setAutoProgress(65 + (done / Math.max(1, total)) * 30, 'Генерация изображений', 'Готово ' + done + ' из ' + total + ': ' + subject));
      if (images.failed) generationTracker.mark('error','photos',{kind:'response-unavailable'});
      if (images.generated) note += ' Автоматически созданы и вставлены изображения: ' + images.generated + '.' + (images.failed ? ' Не удалось создать: ' + images.failed + ' — их можно перегенерировать или загрузить свои фото.' : '');
      else note += ' Для выбранной композиции отдельные фотографии не требуются.';
    } catch (error) {
      generationTracker.mark('error','photos',{kind:'response-unavailable'});
      note += ' Генерация фотографий не завершена: ' + error.message + ' Можно повторить позже или загрузить свои снимки.';
    }
    setAutoStatus(note);
    refreshAiUsage();
  }
  if (onlineGeneration && result.project.id===generatedProjectId) {
    // Finish pending edits before capturing the immutable source for design.
    renderPendingChanges();
    const capturedRaw=state.raw;
    const capturedText=JSON.stringify(capturedRaw);
    const isCurrent=()=>result.project.id===generatedProjectId && JSON.stringify(state.raw)===capturedText;
    const controller=new AbortController();
    const stop=$('#auto-cancel-design');
    const onProjectChange=()=>controller.abort();
    const timeout=setTimeout(()=>controller.abort(),240_000);
    stop.hidden=false;
    stop.onclick=()=>controller.abort();
    document.addEventListener('uds-project-changed',onProjectChange);
    generationTracker.mark('stage','design');
    setAutoProgress(96,'AI проектирует индивидуальный сайт','UX, UI, SVG, 3D, анимация, сравнение и коррекция · до '+MAXIMUM_DESIGN_OPTIONS.maxCalls+' обращений');
    setAutoStatus(note+' AI проектирует индивидуальный дизайн…');
    try {
      const design=await generatePrimaryComposition(capturedRaw,{endpoint,signal:controller.signal,isCurrent});
      if(design.preview)generationTracker.server(design.preview);
      if(design.status==='ready' && isCurrent()){
        const {content,...snapshot}=design.snapshot;
        state.raw={...state.raw,aiPrimaryDraft:snapshot};
        run();
        if(result.primary?.status==='ready'){
          generationTracker.mark('stage','layout');
          flushScheduledPersist();
          generationTracker.mark('stage','save',{save:diagnosticSave.status});
          note+=' Индивидуальный AI-дизайн применён к основному сайту.';
          const layout=design.layoutQuality;
          if(layout?.status==='corrected')note+=' Адаптивная вёрстка: замечаний '+layout.before+' → '+layout.after+'.';
          else if(layout?.status==='clean')note+=' Локальная проверка вёрстки: замечаний нет.';
          else if(layout?.status==='reviewed')note+=' Локальная проверка вёрстки: замечаний '+layout.before+'.';
          else if(layout?.status==='unavailable')note+=' Локальная проверка вёрстки недоступна.';
        }else{
          state.raw=capturedRaw;
          run();
          note+=' AI-композиция не завершена: проверка основного вывода не пройдена.';
        }
      }else{
        if(!design.preview)generationTracker.mark('error',design.status==='cancelled'?'cancelled':'design',{kind:design.status==='cancelled'?'cancelled':'client-validation'});
        const reason=design.status==='cancelled'?'остановлена':design.status==='stale'?'проект изменился':(design.preview&&designFailureMessage(design.preview))||'ответ недоступен';
        note+=' AI-композиция не завершена ('+reason+'). Базовый проект сформирован.';
      }
      const preview=design.preview;
      if(preview){
        const accounting=summarizePrimaryBudget(preview);
        if(accounting){note+=' Обращений к AI на дизайн: '+accounting.used+' из '+accounting.limit+'.';if(accounting.totalTokens!==null)note+=' Учтено токенов: '+accounting.totalTokens+(accounting.complete?'':' (неполные данные)')+'.';}
        logAi({kind:'text',label:'Индивидуальный AI-дизайн',status:design.status==='ready'?'ok':'error',error:design.status==='ready'?'':designFailureMessage(preview)||design.status,tokens:accounting?.totalTokens??null});
      }
      refreshAiUsage();
    }catch(error){
      generationTracker.mark('error','design',{kind:'response-unavailable'});
      note+=' AI-композиция не завершена. Базовый проект сформирован.';
    }finally{
      clearTimeout(timeout);
      stop.hidden=true;
      stop.onclick=null;
      document.removeEventListener('uds-project-changed',onProjectChange);
    }
  } else if(onlineGeneration) note+=' AI-композиция не завершена: открыт другой проект.';
  // Статус обязателен и для локального режима без AI endpoint.
  // Иначе генерация проходит, но пользователь и E2E-тест не видят завершения.
  setAutoStatus(note);
  const hasWarnings = /AI-сервер недоступен|не завершена|Не удалось создать|не удалось/i.test(note);
  setAutoProgress(100, hasWarnings ? 'Завершено с предупреждениями' : 'Генерация завершена', note);
  flushScheduledPersist();
  const save = result.project.id === generatedProjectId ? diagnosticSave : {status:'unknown'};
  generationTracker.finish(hasWarnings?'partial':'ready',save.status,save.result);
  go.disabled = false;
  selectTab($('#tab-preview'));
  toast(note);
});
let timer;
function renderPendingChanges() {
  if (!timer) return;
  clearTimeout(timer);
  timer = null;
  run();
}
const schedule = () => { clearTimeout(timer); timer = setTimeout(renderPendingChanges, 220); };

const ul = arr => (arr.length ? `<ul>${arr.map(x => `<li>${esc(x)}</li>`).join('')}</ul>` : '<span class="note">—</span>');
const kv = rows => `<dl class="kv">${rows.map(([k, v]) => `<dt>${k}</dt><dd>${v}</dd>`).join('')}</dl>`;

function renderVisualAssetLibrary() {
  const mobile = state.raw.imageArtDirection?.mobileSources || {};
  const assets = [];
  const hero = state.raw.images?.hero;
  if (hero) assets.push({ role: 'Первый экран', name: 'Hero', desktop: hero, phone: state.raw.images?.heroMobile || '', detail: 'Главная фотография сайта', index: 0 });
  (state.raw.gallery || []).forEach((item, index) => {
    if (item?.src) assets.push({ role: 'Галерея', name: item.caption || `Фото ${index + 1}`, desktop: item.src, phone: mobile.gallery?.[index] || '', detail: `Изображение ${index + 1}`, index });
  });
  (state.raw.services || []).forEach((item, index) => {
    const src = Array.isArray(item) ? item[3] : item?.image;
    if (src) assets.push({ role: 'Карточка', name: Array.isArray(item) ? item[0] : item.title || `Позиция ${index + 1}`, desktop: src, phone: mobile.services?.[index] || '', detail: 'Товар или услуга', index });
  });
  (Array.isArray(state.raw.cases) ? state.raw.cases : []).forEach((item, index) => {
    const src = Array.isArray(item) ? item[3] : item?.image;
    const name = Array.isArray(item) ? item[0] : item?.title;
    const alt = Array.isArray(item) ? item[4] : item?.alt;
    if (src) assets.push({ role: /^AI-концепт/i.test(String(alt || '')) ? 'Кейс · AI-концепт' : 'Кейс', name: name || `Кейс ${index + 1}`, desktop: src, phone: '', detail: /^AI-концепт/i.test(String(alt || '')) ? 'Иллюстрация, не подтверждение выполненной работы' : 'Изображение кейса', index });
  });
  const mobileCount = assets.filter(item => item.phone).length;
  const cropPreview = (item, role, index) => {
    const entry = role === 'hero' ? state.raw.imageArtDirection?.hero : state.raw.imageArtDirection?.[role]?.[index];
    const viewports = [['desktop','Компьютер','16 / 9'],['tablet','Планшет','4 / 3'],['mobile','Телефон','3 / 4']];
    return '<div class="asset-library__crops">' + viewports.map(([viewport,label,ratio]) => {
      const focal = entry?.[viewport] || {};
      const src = viewport === 'mobile' && item.phone ? item.phone : item.desktop;
      const position = cropCoordinate(focal.x) + '% ' + cropCoordinate(focal.y) + '%';
      return `<figure><div class="asset-library__crop-frame" style="aspect-ratio:${ratio}"><img src="${esc(src)}" alt="" loading="lazy" style="object-position:${position}"></div><figcaption>${label}</figcaption></figure>`;
    }).join('') + `</div><button type="button" class="asset-library__crop-action" data-open-crop-role="${role}" data-open-crop-index="${index}">Настроить кадрирование</button>`;
  };
  return `<section class="asset-library" aria-labelledby="asset-library-title">
    <div class="asset-library__head"><div><h2 id="asset-library-title">Библиотека изображений</h2><p class="note">Фотографии проекта: назначение, десктопная версия и отдельный кадр для телефона.</p></div>
    <div class="asset-library__stats"><b>${assets.length}</b><span>фото</span><b>${mobileCount}</b><span>мобильных версий</span></div></div>
    ${assets.length ? `<div class="asset-library__grid">${assets.map(item => `<article class="asset-library__item">
      <div class="asset-library__meta"><span class="asset-library__role">${esc(item.role)}</span><b>${esc(item.name)}</b><small>${esc(item.detail)}</small></div>
      ${cropPreview(item, item.role === 'Первый экран' ? 'hero' : item.role === 'Галерея' ? 'gallery' : item.role.startsWith('Кейс') ? 'cases' : 'services', item.index)}
      <div class="asset-library__mobile">${item.phone ? `<img src="${esc(item.phone)}" alt="" loading="lazy"><span class="is-ready">Отдельное фото для телефона</span>` : `<span class="is-empty">Мобильная версия использует основной кадр</span>`}</div>
    </article>`).join('')}</div>` : '<p class="note asset-library__empty">Фотографий пока нет. Добавьте Hero, изображения галереи или фото карточек.</p>'}
    <div class="asset-library__actions"><button type="button" data-open-image-settings>Управлять фотографиями</button><button type="button" data-open-image-audit>Проверить качество фото</button></div>
  </section>`;
}

document.addEventListener('click', e => {
  if (!e.target.closest('#drop-references') || !result?.concept?.libraryUse) return;
  delete result.concept.libraryUse;
  result.concept.designBrief.contextFactors = (result.concept.designBrief.contextFactors || []).filter(x => !x.includes('Конкурентная среда:'));
  renderConcept();
  toast('Референсы исключены из текущей концепции');
});

function renderConcept() {
  const c = result.concept, b = c.designBrief, d = c.designDNA, h = c.homepage, u = c.uniquenessCheck, vs = c.visualSystem;
  const name = id => (id ? `${ARCHETYPES[id].name} <span class="note">(${ARCHETYPES[id].ru})</span>` : '<span class="note">—</span>');
  const pal = vs.palette;
  const sw = [['Фон', pal.bg, pal.text], ['Поверхность', pal.surface, pal.text], ['Текст', pal.text, pal.bg], ['Вторичный текст', pal.muted, pal.bg], ['Акцент', pal.accent, pal.accentText], ['Тон', pal.tint, pal.text]];
  $('#view-concept').innerHTML = `
<h2>Design Brief</h2><div class="card">${kv([
    ['Бизнес', esc(b.businessType)], ['Продукт', esc(b.product) || '—'], ['Аудитория', esc(b.audience)], ['Целевое действие', esc(b.primaryGoal)],
    ['Характер бренда', esc(b.brandCharacter)], ['Приоритет контента', `<div class="chips">${b.contentPriority.map(x => `<span class="chip">${esc(x)}</span>`).join('')}</div>`],
    ['Доказательства доверия', ul(b.trustProofs)], ['Ограничения', ul(b.constraints)], ['Гипотезы', ul(b.assumptions)],
  ])}</div>
${renderVisualAssetLibrary()}
${c.libraryUse ? `<section class="card" id="library-reference-panel"><h2>Библиотека шаблонов</h2><p><b>Использованы профили:</b> ${ul(c.libraryUse.references.map(r => `«${r.name}» — ${r.category}`))}</p><h3>Применённые принципы</h3>${ul(c.libraryUse.applied)}<h3>Чем проект отличается</h3>${ul(c.libraryUse.divergence)}<button type="button" id="drop-references">Убрать референсы из проекта</button></section>` : ''}
<h2>Design DNA</h2><div class="card">${kv([
    ['Концепция', '<b>' + esc(d.conceptName || '') + '</b> <span class="note">— ' + esc(d.conceptFormula || '') + '</span>'], ['Что учтено', ul(b.contextFactors || [])],
    ['Основная архитектура', name(d.primaryArchetype)], ['Вспомогательная', name(d.secondaryArchetype)], ['Обоснование', esc(d.selectionRationale)],
    ['Цвет', esc(d.colorDirection)], ['Типографика', esc(d.typographyDirection)], ['Изображения', esc(d.imageDirection)], ['Движение', esc(d.motionDirection)],
    ['Арт-дирекция', esc(vs.artDirection?.label || 'Авто по нише и содержимому')], ['Шапка', esc(c.homepage.navigationPattern)], ['Положение заголовка', esc(c.homepage.heroComposition)],
    ['Форма', esc(vs.shape.label)], ['Кнопки', esc(vs.button.label)], ['Карточки', esc(MECHANICS[vs.variants.itemsMechanic || 'none'] || '')], ['Фото', esc(MASKS[vs.forms?.mask || 'none'] || '')], ['Эффект текста', esc(TEXT_EFFECTS[vs.textEffect || 'none'] || '')], ['Переходы', esc(describeTransition(vs.transition))], ['Фактура и свет', esc(describeCinematicLayers(vs.cinematicLayers)) + (vs.cinematicLayers ? ' <span class="note">— ' + esc(vs.cinematicLayers.rationale) + '</span>' : '')], ['Графика', vs.graphicDirection ? esc(vs.graphicDirection.ru) + ' <span class="note">— ' + esc(vs.graphicDirection.assetBrief || '') + '</span>' : ''], ['Пара шрифтов', esc(vs.typography.pair || 'системные шрифты')],
    ['Форма', esc(vs.shape.label)], ['Кнопки', esc(vs.button.label)], ['Карточки', esc(MECHANICS[vs.variants.itemsMechanic || 'none'] || '')], ['Фото', esc(MASKS[vs.forms?.mask || 'none'] || '')], ['Эффект текста', esc(TEXT_EFFECTS[vs.textEffect || 'none'] || '')], ['Эффекты', esc(describeEffects(vs.effects))], ['Фон секции', esc(Object.entries(vs.sectionBackdrops || {}).map(([id, style]) => `${id}: ${{'accent-glow':'мягкое свечение','soft-wash':'градиентная вуаль','technical-grid':'тонкая сетка'}[style] || style}`).join(' · ') || 'без дополнительного акцента')], ['Типографика', esc(TYPE_STYLES[vs.typography2?.typeStyle] || 'без доп. оформления')], ['Раскладка секций', esc(SECTION_LAYOUTS[vs.sectionLayout] || vs.sectionLayout)], ['Анимации', esc('текст — ' + (TEXT_ANIMATIONS[vs.typography2?.textAnimation] || 'без') + '; кнопки — ' + (BUTTON_ANIMATIONS[vs.typography2?.buttonAnimation] || 'без'))], ['Форма карточек', esc(CARD_SHAPES[vs.variety?.cardShape] || '—')], ['Появление', esc(REVEALS[vs.variety?.reveal] || '—') + (vs.variety?.revealForced || vs.motionPlan?.mechanics.includes('scroll-reveal') ? '' : ' <span class="note">— не включено планом движения</span>')], ['Фактура и свет', esc(describeCinematicLayers(vs.cinematicLayers)) + (vs.cinematicLayers ? ' <span class="note">— ' + esc(vs.cinematicLayers.rationale) + '</span>' : '')], ['Графика', vs.graphicDirection ? esc(vs.graphicDirection.ru) + ' <span class="note">— ' + esc(vs.graphicDirection.assetBrief || '') + '</span>' : ''], ['Пара шрифтов', esc(vs.typography.pair || 'системные шрифты')],
  ])}</div>
<h2>Палитра и контраст</h2>
<div class="swatches">${sw.map(([n, bg, fg]) => `<div class="swatch" style="background:${bg};color:${fg}"><b>${n}</b>${bg}</div>`).join('')}</div>
<table style="margin-top:12px"><thead><tr><th>Пара</th><th>Контраст</th></tr></thead><tbody>${pal.pairs.map(p => `<tr><td>${esc(p.name)}</td><td>${p.ratio}:1 ${p.ratio >= 4.5 ? '✓' : '✗'}</td></tr>`).join('')}</tbody></table>
<h2>Главная страница</h2><div class="card">${kv([
    ['Первый экран', esc(h.heroComposition)], ['Навигация', esc(h.navigationPattern)], ['Основной CTA', esc(h.primaryCTA)],
    ['Секции', `<ol style="margin:0;padding-left:20px">${h.sections.map(s => `<li><b>${esc(s.id)}</b> — ${esc(s.role)}</li>`).join('')}</ol>`],
  ])}</div>
<h2>Антишаблонная проверка</h2><div class="card">${kv([
    ['Шаблонность', u.templateReuseDetected ? '<b style="color:var(--err)">обнаружена и не устранена</b>' : 'не обнаружена или устранена'],
    ['Найденные повторы', ul(u.repeatedPatterns)], ['Что изменено', ul(u.differentiationActions)],
    ['Сравнение с соседями', u.comparedWith.length ? ul(u.comparedWith.map(x => `${x.brand}: сходство ${Math.round(x.similarity * 100)}%`)) : '<span class="note">Реестр пуст — сохраните проекты кнопкой «В реестр», чтобы следующие генерации сравнивались с ними.</span>'],
  ])}</div>`;
}

let imageAuditRun = 0;
function collectImageAssets() {
  const out = [];
  const hero = state.raw.images?.hero;
  if (hero) out.push({ role: 'hero', label: 'Первый экран', src: hero });
  (state.raw.gallery || []).forEach((g, i) => { if (g?.src) out.push({ role: 'gallery', label: g.caption || `Галерея ${i + 1}`, src: g.src }); });
  (state.raw.services || []).forEach((s, i) => {
    const src = Array.isArray(s) ? s[3] : s?.image;
    if (src) out.push({ role: 'service', label: Array.isArray(s) ? s[0] : s.title || `Позиция ${i + 1}`, src });
  });
  return out;
}
function inspectImage(asset) {
  return new Promise(resolve => {
    const img = new Image();
    img.onload = () => {
      const width = img.naturalWidth, height = img.naturalHeight, ratio = width / Math.max(1, height);
      const warnings = [], tips = [], minSide = Math.min(width, height);
      if (asset.role === 'hero' && (width < 1200 || height < 650)) warnings.push('Для первого экрана разрешение может быть маловато; ориентир — от 1600 × 900 px.');
      if (asset.role === 'gallery' && minSide < 700) warnings.push('Для галереи желательно не менее 700 px по короткой стороне.');
      if (asset.role === 'service' && minSide < 600) warnings.push('Для карточки товара или услуги желательно не менее 600 px по короткой стороне.');
      if (asset.role === 'hero') {
        if (ratio < 1.25) tips.push('Широкий экран: кадр может выглядеть тесно. Подготовьте горизонтальную версию около 16:9.');
        if (ratio > 2.1) tips.push('Мобильный экран: при заполнении блока по ширине верх и низ могут обрезаться. Проверьте важный объект в центральной безопасной зоне или подготовьте вертикальный кадр 4:5.');
        else tips.push('Мобильный экран: проверьте, что главный объект остаётся в центральной части кадра; для портретного блока лучше отдельный кадр 4:5.');
      } else if (asset.role === 'service') {
        if (ratio < 0.78 || ratio > 1.35) tips.push('Карточка обычно лучше смотрится с квадратным кадром 1:1; при обрезке проверьте, что товар целиком виден.');
      } else if (ratio < 0.72 || ratio > 1.8) tips.push('Галерея: необычные пропорции могут обрезаться в сетке. Проверьте кадрирование и главный объект.');
      let brightness = null, detail = null, visualHash = '';
      if (asset.src.startsWith('data:image/')) {
        try {
          const canvas = document.createElement('canvas');
          canvas.width = 64; canvas.height = 64;
          const ctx = canvas.getContext('2d', { willReadFrequently: true });
          if (ctx) {
            ctx.drawImage(img, 0, 0, 64, 64);
            const pixels = ctx.getImageData(0, 0, 64, 64).data;
            let sum = 0, count = 0, edges = 0, edgeCount = 0, prev = null;
            const zoneSums = [0,0,0], zoneCounts = [0,0,0];
            let minLuminance = 255, maxLuminance = 0;
            for (let y = 0; y < 64; y++) for (let x = 0; x < 64; x++) {
              const i = (y * 64 + x) * 4;
              const l = .2126 * pixels[i] + .7152 * pixels[i + 1] + .0722 * pixels[i + 2];
              sum += l; count++;
              const zone = Math.min(2, Math.floor(x / (64 / 3)));
              zoneSums[zone] += l; zoneCounts[zone]++;
              minLuminance = Math.min(minLuminance, l); maxLuminance = Math.max(maxLuminance, l);
              if (x && prev !== null) { edges += Math.abs(l - prev); edgeCount++; }
              if (y) { const up = ((y - 1) * 64 + x) * 4; const ul = .2126 * pixels[up] + .7152 * pixels[up + 1] + .0722 * pixels[up + 2]; edges += Math.abs(l - ul); edgeCount++; }
              prev = l;
            }
            brightness = count ? sum / count : null;
            detail = edgeCount ? edges / edgeCount : null;
            asset._brightnessZones = zoneSums.map((value,index) => zoneCounts[index] ? value / zoneCounts[index] : null);
            asset._luminanceRange = maxLuminance - minLuminance;
            const hashCanvas = document.createElement('canvas');
            hashCanvas.width = 8; hashCanvas.height = 8;
            const hashContext = hashCanvas.getContext('2d', { willReadFrequently: true });
            if (hashContext) {
              hashContext.drawImage(img, 0, 0, 8, 8);
              const sample = hashContext.getImageData(0, 0, 8, 8).data;
              const luminance = [];
              for (let i = 0; i < sample.length; i += 4) luminance.push(.2126 * sample[i] + .7152 * sample[i + 1] + .0722 * sample[i + 2]);
              const average = luminance.reduce((a, b) => a + b, 0) / luminance.length;
              if (Math.max(...luminance) - Math.min(...luminance) > 8) visualHash = luminance.map(v => v >= average ? '1' : '0').join('');
            }
          }
        } catch { /* Проверка пикселей может быть недоступна для отдельных форматов. */ }
      }
      if (brightness !== null && brightness < 48) warnings.push('Кадр выглядит очень тёмным по средней яркости; проверьте детали в тенях.');
      if (detail !== null && detail < 5) warnings.push('Мало мелких деталей на уменьшенной копии: возможна мягкость или расфокус. Проверьте фото визуально.');
      resolve({ ...asset, width, height, ratio, warnings, tips, brightness, detail, visualHash, brightnessZones: asset._brightnessZones || null, luminanceRange: asset._luminanceRange ?? null });
    };
    img.onerror = () => resolve({ ...asset, error: 'Не удалось прочитать изображение. Проверьте ссылку или формат.', warnings: [], tips: [] });
    img.src = asset.src;
  });
}
function hammingDistance(a, b) {
  if (!a || !b || a.length !== b.length) return Infinity;
  let distance = 0;
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) distance++;
  return distance;
}
// AI Image Director PRO: задание на каждое место для изображения на странице — и до загрузки фото тоже.
function renderImageTasks() {
  if (!result) return '';
  const { slots, filled, total } = imageSlots(result.project, result.concept);
  return `<section class="image-tasks" aria-labelledby="image-tasks-title">
    <h3 id="image-tasks-title">Задания на изображения</h3>
    <p class="note">Заполнено мест: <b>${filled} из ${total}</b>. Для каждого места — сюжет, ракурс, свет, фон, композиция и формат под выбранную раскладку. Раскройте задание, чтобы изменить промпт и создать одно фото через подключённый AI-сервер.</p>
    <div class="spec-actions"><button type="button" data-image-tasks="copy">Скопировать все задания</button><button type="button" data-image-tasks="download">Скачать задания (.txt)</button></div>
    <div class="image-tasks__list">${slots.map(slot => `<details class="image-task ${slot.filled ? 'is-filled' : 'is-missing'}"><summary><b>${esc(slot.label)}</b><span>${slot.filled ? 'фото есть' : 'нужно фото'} · ${esc(slot.aspect)}</span></summary><pre>${esc(slotBrief(slot, result.project))}</pre><button type="button" data-generate-slot="${esc(slot.id)}">${slot.filled ? 'Перегенерировать фото' : 'Создать фото'}</button></details>`).join('')}</div>
  </section>`;
}
async function renderImageIntelligence() {
  const host = $('#image-intelligence');
  if (!host) return;
  const token = ++imageAuditRun;
  const assets = collectImageAssets();
  if (!assets.length) { host.innerHTML = '<p class="note">Фотографии пока не добавлены. Загрузите снимки в разделе «Изображения», чтобы проверить их качество и кадрирование.</p>' + renderImageTasks(); return; }
  host.innerHTML = '<p class="note">Проверяем разрешение, пропорции, яркость и детализацию загруженных фотографий…</p>';
  const reports = await Promise.all(assets.map(inspectImage));
  if (token !== imageAuditRun || !host.isConnected) return;
  const warningCount = reports.reduce((n, r) => n + r.warnings.length, 0);
  const sourceCounts = new Map();
  reports.forEach(r => sourceCounts.set(r.src, (sourceCounts.get(r.src) || 0) + 1));
  const duplicateCount = [...sourceCounts.values()].filter(n => n > 1).reduce((n, count) => n + count - 1, 0);
  const comparable = reports.filter(r => r.visualHash && !r.error);
  const nearDuplicatePairs = [];
  for (let i = 0; i < comparable.length; i++) for (let j = i + 1; j < comparable.length; j++) {
    if (comparable[i].src === comparable[j].src) continue;
    const distance = hammingDistance(comparable[i].visualHash, comparable[j].visualHash);
    if (distance <= 5) nearDuplicatePairs.push([comparable[i], comparable[j], distance]);
  }
  const nearDuplicateCount = nearDuplicatePairs.length;
  const missingRoles = ['hero','gallery','service'].filter(role => !reports.some(r => r.role === role));
  const visual = renderVisualAssetDirector(reports, duplicateCount, nearDuplicateCount, missingRoles, nearDuplicatePairs);
  host.innerHTML = `<p class="summary ${warningCount || duplicateCount ? 'err' : 'ok'}">Проверено изображений: ${reports.length}. Замечаний по качеству: ${warningCount}. Точных повторов: ${duplicateCount}. Похожих кадров: ${nearDuplicateCount}.</p>
  <div class="image-audit-grid">${reports.map(r => `<article class="image-audit-card">
    <div class="image-audit-head"><b>${esc(r.label)}</b><span class="note">${r.role === 'hero' ? 'Первый экран' : r.role === 'service' ? 'Карточка' : 'Галерея'}</span></div>
    <div class="image-audit-body"><img src="${esc(r.src)}" alt="" loading="lazy"><div><b>${r.error ? 'Не удалось проверить' : `${r.width} × ${r.height} px`}</b><span class="note">${r.error ? esc(r.error) : `Пропорции: ${r.ratio.toFixed(2)}:1`}</span>
    ${r.warnings.map(w => `<p class="image-audit-warning">${esc(w)}</p>`).join('')}${r.tips.map(t => `<p class="image-audit-tip">${esc(t)}</p>`).join('')}${!r.warnings.length && !r.tips.length && !r.error ? '<p class="image-audit-ok">Явных проблем по базовым параметрам не обнаружено.</p>' : ''}</div></div>
  </article>`).join('')}</div>
  ${visual}
  ${renderImageTasks()}
  <p class="note">Автоматическая оценка — ориентир, а не экспертное распознавание сюжета. Реальное размытие, важный объект и точку обрезки обязательно проверьте в предпросмотре на ширине 320, 768 и 1280 px.</p>`;
}

function buildVisualQualityReport(reports) {
  const valid = reports.filter(r => !r.error);
  const hero = valid.find(r => r.role === 'hero');
  const gallery = valid.filter(r => r.role === 'gallery');
  const items = [];
  if (hero?.brightnessZones) {
    const names = ['Левая зона','Центр','Правая зона'];
    const zones = hero.brightnessZones.map((value,index) => ({ name:names[index], value })).filter(z => z.value !== null);
    const dark = zones.filter(z => z.value < 55);
    const bright = zones.filter(z => z.value > 205);
    if (dark.length) items.push({level:'check',title:'Тёмные зоны на Hero',text:dark.map(z => z.name.toLowerCase()).join(', ') + ' заметно темнее. Светлый текст может читаться лучше, но проверьте реальный контраст.'});
    if (bright.length) items.push({level:'check',title:'Светлые зоны на Hero',text:bright.map(z => z.name.toLowerCase()).join(', ') + ' очень светлые. Для белого текста может понадобиться затемняющий overlay.'});
    if (!dark.length && !bright.length) items.push({level:'manual',title:'Проверить контраст текста на Hero',text:'Средняя яркость зон без крайних значений. Проверьте фактический цвет текста, градиент и читаемость на реальном макете.'});
    if (hero.luminanceRange !== null && hero.luminanceRange < 55) items.push({level:'check',title:'Низкий тональный диапазон Hero',text:'Кадр выглядит довольно равномерным. Убедитесь, что текст не теряется на похожем по яркости фоне.'});
  } else if (hero) items.push({level:'manual',title:'Контраст Hero не измерен',text:'Для этого источника пиксельный анализ недоступен. Проверьте контраст заголовка вручную.'});
  const tonal = gallery.filter(r => Number.isFinite(r.brightness));
  if (tonal.length >= 2) {
    const values = tonal.map(r => r.brightness);
    const spread = Math.max(...values) - Math.min(...values);
    if (spread > 75) items.push({level:'check',title:'Разный тональный характер галереи',text:'Разброс средней яркости кадров около ' + Math.round(spread) + ' пунктов. Проверьте единообразие экспозиции и цветокоррекции.'});
    else items.push({level:'good',title:'Тональная серия выглядит согласованно',text:'Разброс средней яркости невелик. Дополнительно проверьте баланс белого и насыщенность глазами.'});
  } else if (gallery.length) items.push({level:'manual',title:'Согласованность галереи',text:'Недостаточно доступных измерений для сравнения тональности. Сверьте баланс белого и цветокоррекцию вручную.'});
  if (!items.length) items.push({level:'manual',title:'Визуальная проверка',text:'Добавьте изображения с доступным локальным анализом или проверьте освещение и читаемость вручную.'});
  return items;
}

function scoreAssetForRole(report, role) {
  if (!report || report.error) return { score: 0, reasons: ['Изображение не удалось проверить'] };
  const reasons = [];
  const ratio = Number(report.ratio) || 0;
  const minSide = Math.min(Number(report.width) || 0, Number(report.height) || 0);
  let score = 35;
  if (role === 'hero') {
    const ratioScore = ratio >= 1.45 && ratio <= 2.05 ? 25 : ratio >= 1.25 && ratio <= 2.3 ? 15 : 0;
    score += ratioScore; reasons.push(ratioScore ? 'Подходит широкий формат' : 'Для Hero лучше отдельный широкий кадр');
    const sizeScore = report.width >= 1600 && report.height >= 900 ? 25 : report.width >= 1200 && report.height >= 650 ? 15 : 0;
    score += sizeScore; reasons.push(sizeScore ? 'Достаточное разрешение для большого экрана' : 'Нужно изображение большего разрешения');
  } else if (role === 'gallery') {
    const ratioScore = ratio >= 0.65 && ratio <= 2.0 ? 25 : 8;
    score += ratioScore; reasons.push(ratioScore > 10 ? 'Формат пригоден для галерейной сетки' : 'Проверьте необычную пропорцию');
    const sizeScore = minSide >= 1000 ? 25 : minSide >= 700 ? 15 : 0;
    score += sizeScore; reasons.push(sizeScore ? 'Хороший запас разрешения' : 'Для крупного просмотра желательно больше пикселей');
  } else {
    const ratioScore = ratio >= 0.82 && ratio <= 1.25 ? 25 : ratio >= 0.65 && ratio <= 1.5 ? 15 : 0;
    score += ratioScore; reasons.push(ratioScore ? 'Близко к квадратному формату карточки' : 'Подготовьте квадратный вариант 1:1');
    const sizeScore = minSide >= 900 ? 25 : minSide >= 600 ? 15 : 0;
    score += sizeScore; reasons.push(sizeScore ? 'Достаточное разрешение для карточки' : 'Нужно большее разрешение');
  }
  if (report.brightness !== null && report.brightness !== undefined) {
    const lightScore = report.brightness >= 55 && report.brightness <= 220 ? 10 : 0;
    score += lightScore; reasons.push(lightScore ? 'Средняя яркость в рабочем диапазоне' : 'Проверьте экспозицию и читаемость деталей');
  }
  if (report.detail !== null && report.detail !== undefined) {
    const detailScore = report.detail >= 7 ? 5 : 0;
    score += detailScore; reasons.push(detailScore ? 'Есть локальная детализация' : 'Проверьте резкость вручную');
  }
  return { score: Math.min(100, score), reasons };
}
function buildSmartImageMatches(reports) {
  return ['hero','gallery','service'].map(role => {
    const candidates = reports.map(report => ({ report, ...scoreAssetForRole(report, role) }))
      .filter(item => !item.report.error).sort((a,b) => b.score - a.score);
    return { role, best: candidates[0] || null, current: reports.filter(r => r.role === role).length };
  });
}
function buildAssetRecommendations(reports, nearDuplicateCount = 0) {
  const recommendations = [];
  const hero = reports.find(r => r.role === 'hero');
  const gallery = reports.filter(r => r.role === 'gallery' && !r.error);
  const serviceImages = reports.filter(r => r.role === 'service' && !r.error);
  const serviceCount = Array.isArray(state.raw.services) ? state.raw.services.length : 0;
  if (!hero) recommendations.push({ level: 'important', title: 'Главный кадр не добавлен', text: 'Добавьте горизонтальную фотографию 16:9 от 1600 × 900 px. Оставьте свободную область под заголовок и кнопку.' });
  else {
    if (hero.width < 1600 || hero.height < 900) recommendations.push({ level: 'check', title: 'Усилить главный кадр', text: 'Для большого экрана подготовьте исходник от 1600 × 900 px, чтобы сохранить детализацию.' });
    if (hero.ratio < 1.35 || hero.ratio > 2.2) recommendations.push({ level: 'check', title: 'Проверить пропорции Hero', text: 'Подготовьте отдельный горизонтальный вариант 16:9 и проверьте мобильную обрезку.' });
    recommendations.push({ level: 'manual', title: 'Проверить свободную зону под текст', text: 'Убедитесь, что заголовок и CTA не закрывают лицо, товар или важную деталь. Алгоритм не распознаёт сюжет и свободное пространство на фотографии.' });
  }
  if (gallery.length < 4) recommendations.push({ level: 'important', title: 'Расширить фотогалерею', text: 'Добавьте 4–6 разных кадров: общий план, средний план, деталь, процесс и атмосферный контекст.' });
  else {
    const formats = new Set(gallery.map(r => r.ratio < 0.82 ? 'portrait' : r.ratio > 1.25 ? 'landscape' : 'square'));
    if (formats.size === 1) recommendations.push({ level: 'check', title: 'Разнообразить композицию галереи', text: 'Добавьте вертикальный или квадратный ракурс, чередуйте общие планы и крупные детали.' });
    else recommendations.push({ level: 'good', title: 'Форматы галереи разнообразны', text: 'В наборе есть разные пропорции. Проверьте, что каждый кадр показывает новую сторону работы или продукта.' });
  }
  if (nearDuplicateCount) recommendations.push({ level: 'important', title: 'Заменить похожие кадры', text: 'Оставьте наиболее сильный кадр, а похожий замените другим ракурсом или сценой.' });
  if (serviceCount && serviceImages.length < serviceCount) recommendations.push({ level: 'check', title: 'Добавить фото к позициям', text: 'Не у каждой позиции есть фотография. Добавьте отдельное изображение для каждого товара или услуги, если это уместно.' });
  if (!serviceCount && !serviceImages.length) recommendations.push({ level: 'manual', title: 'Фото карточек не обязательны', text: 'Если сайт не показывает отдельные товары или услуги карточками, этот тип изображений можно не добавлять.' });
  return recommendations;
}
function buildPhotoShotList(niche, tier) {
  const subject = String(niche || 'предложение бизнеса').trim();
  const luxury = tier === 'luxury';
  const premium = luxury || tier === 'premium';
  const light = luxury ? 'Большой мягкий источник сбоку, контролируемые глубокие тени и чистые блики.' : premium ? 'Естественный направленный свет из окна или большой рассеиватель; мягкое заполнение теней.' : 'Мягкий естественный свет без жёсткой вспышки и цветных рефлексов.';
  const background = luxury ? 'Минимальная сценография, натуральные материалы, чистый фон и осознанное пустое пространство.' : premium ? 'Спокойный фактурный фон, ограниченный реквизит, палитра согласована с сайтом.' : 'Реальная аккуратная среда без визуального шума.';
  return [
    {title:'Hero — ключевой образ',scene:'Один главный сюжет, раскрывающий ' + subject + '; объект или результат читается с первого взгляда.',plan:'Общий / средне-общий',angle:'На уровне объекта, лёгкий диагональный ракурс',light,background,composition:'Оставить 35–45% спокойной зоны с одной стороны под заголовок и CTA; важные детали не помещать под текст.',format:'Горизонталь 16:9',resolution:'От 2400 × 1350 px, желательно RAW'},
    {title:'Контекст и пространство',scene:'Показать реальное место, окружение или контекст использования.',plan:'Общий план',angle:'Прямой или из угла помещения, вертикали без завала',light,background,composition:'Сохранить глубину переднего, среднего и заднего плана.',format:'Горизонталь 3:2',resolution:'От 2400 px по длинной стороне'},
    {title:'Процесс / работа',scene:'Зафиксировать реальный этап работы; не инсценировать несуществующие действия.',plan:'Средний план',angle:'¾ сбоку, на уровне действия',light,background,composition:'Главное действие в фокусе, руки и инструмент не обрезать случайно.',format:'Вертикаль 4:5 и горизонталь 3:2',resolution:'От 2000 px по длинной стороне'},
    {title:'Макродеталь / фактура',scene:'Показать материал, текстуру, отделку или важную деталь реального объекта.',plan:'Крупный / макро',angle:'Боковой скользящий угол для проявления фактуры',light:'Мягкий боковой свет, подчёркивающий рельеф без искусственного блеска.',background:'Нейтральная поверхность, минимум отвлекающих элементов.',composition:'Одна деталь занимает кадр; оставить запас по краям.',format:'Квадрат 1:1',resolution:'От 2000 × 2000 px'},
    {title:'Результат / готовый объект',scene:'Показать реальный итог работы или объект целиком без неподтверждённых характеристик.',plan:'Средний и общий — два кадра',angle:'Фронтальный плюс ¾',light,background,composition:'Объект целиком, ровная перспектива, понятный масштаб.',format:'Квадрат 1:1 и вертикаль 4:5',resolution:'От 2000 px по длинной стороне'},
    {title:'Человек / автор / команда (если уместно)',scene:'Естественный портрет специалиста или команды только при наличии согласия.',plan:'Поясной и крупный портрет',angle:'На уровне глаз, лёгкий поворот корпуса',light:'Мягкий боковой свет, естественный оттенок кожи.',background:'Реальная рабочая среда с мягким размытием.',composition:'Оставить пространство вокруг головы; не обрезать суставы по краю.',format:'Вертикаль 4:5',resolution:'От 2000 × 2500 px'},
    {title:'Атмосферный кадр',scene:'Передать настроение бренда через реальную среду, свет и связанные с предложением детали.',plan:'Общий или деталь',angle:'Свободный авторский ракурс',light,background,composition:'Слоистая композиция, один визуальный акцент.',format:'Горизонталь 16:9 и вертикаль 4:5',resolution:'От 2400 px по длинной стороне'},
    {title:'Мобильный вертикальный кадр',scene:'Отдельная композиция для мобильного экрана: ' + subject + ' крупно и ясно.',plan:'Средний план',angle:'Вертикальная съёмка с запасом сверху и снизу',light,background,composition:'Центральная безопасная зона; не полагаться только на обрезку горизонтального Hero.',format:'Вертикаль 4:5 или 3:4',resolution:'От 1600 × 2000 px'}
  ];
}
function formatPhotoShotList(shots) {
  return ['PHOTO ART DIRECTION — ПЛАН ФОТОСЪЁМКИ'].concat(shots.map((s,i) => (i+1)+'. '+s.title+'\nСюжет: '+s.scene+'\nПлан: '+s.plan+'\nРакурс: '+s.angle+'\nСвет: '+s.light+'\nФон: '+s.background+'\nКомпозиция: '+s.composition+'\nФормат: '+s.format+'\nРазрешение: '+s.resolution)).join('\n\n');
}
function renderVisualAssetDirector(reports, duplicateCount, nearDuplicateCount, missingRoles, nearDuplicatePairs = []) {
  const p = normalizeProject(state.raw);
  const dna = result.concept?.designDNA || {};
  const direction = dna.imageDirection || result.analysis?.imageDirection || 'естественный свет, выразительная композиция и честные детали';
  const style = [p.tier === 'luxury' ? 'авторская журнальная съёмка, сдержанная палитра, выразительный свет и много воздуха' : p.tier === 'premium' ? 'коммерческая editorial-съёмка, естественный направленный свет, точная работа с фактурами' : 'чистый естественный свет, достоверные цвета и аккуратная композиция', dna.colorDirection].filter(Boolean).join('; ');
  const sourcePrompts = result.analysis?.imagePrompts || [];
  const roleLabels = { hero: 'Первый экран', gallery: 'Галерея и детали', service: 'Товары и услуги' };
  const tierDirection = p.tier === 'luxury'
    ? 'Люкс-арт-дирекшн: кадр как для печатного интерьерного или fashion-журнала; контролируемые тени, натуральные материалы, точная цветопередача, минимум предметов, визуальная тишина. Не использовать дешёвый стоковый вид, чрезмерную ретушь, искусственный блеск и постановочные улыбки.'
    : p.tier === 'premium'
      ? 'Премиум-арт-дирекшн: правдоподобная профессиональная съёмка, выразительная глубина, натуральные фактуры, аккуратный фон и согласованная цветовая температура. Избегать клипарта, шаблонных стоковых сцен и чрезмерной обработки.'
      : 'Съёмка должна выглядеть достоверно и соответствовать реальному предложению бизнеса.';
  const subject = `Ниша: «${p.niche || 'уточнить нишу'}». Бренд: «${p.brand || 'не указан'}». Визуальное направление: ${direction}. Палитра и характер: ${style}.`;
  const fallback = {
    hero: `Создать главный коммерческий фотокадр для сайта. ${subject} Покажите узнаваемый ключевой объект бизнеса или результат услуги в реальной среде, один ясный визуальный сюжет и сильную точку внимания. Композиция: горизонтальный широкий кадр 16:9; оставьте спокойную свободную область под заголовок и CTA, не перекрывайте главный объект текстом интерфейса. Камера на естественной перспективе, выразительный направленный свет, реалистичные материалы. ${tierDirection} Без текста, логотипов, водяных знаков и вымышленных наград.`,
    gallery: `Серия из 4–6 РАЗНЫХ фотографий для портфолио и галереи сайта. ${subject} Снимите разные сюжеты, а не дубли одного кадра: общий план пространства или результата; средний план ключевой работы; макродеталь материала или фактуры; рабочий процесс и руки специалиста; атмосферный контекст; при наличии реальных согласованных материалов — команда или автор. Чередуйте широкий, вертикальный и квадратный кадр, меняйте дистанцию и точку съёмки. ${tierDirection} Все кадры должны выглядеть частью одной фотосессии, но каждый раскрывать новую сторону предложения. Без текста и водяных знаков.`,
    service: `Достоверная фотография конкретного товара или результата услуги для отдельной карточки. ${subject} Покажите один объект полностью, затем его конструктивную или тактильную деталь; не заменяйте реальный товар абстрактной иллюстрацией и не добавляйте несуществующие функции, аксессуары или маркировку. Квадратный кадр 1:1, объект читается в маленьком размере, фон поддерживает палитру и не отвлекает. ${tierDirection} Без текста, водяных знаков и декоративных надписей.`
  };
  const roleDirections = {
    hero: 'Фокус: один сильный сюжет и свободное пространство для текста первого экрана.',
    gallery: 'Фокус: визуальное разнообразие ракурсов, планов и фактур; каждый кадр должен добавлять новую информацию.',
    service: 'Фокус: точное соответствие реальному товару или услуге, понятный силуэт и читаемая деталь.'
  };
  const buildRolePrompt = (role, source, fallbackPrompt) => [source || fallbackPrompt, roleDirections[role], tierDirection].filter(Boolean).join('\n\n');
  const prompts = {
    hero: buildRolePrompt('hero', sourcePrompts[0], fallback.hero),
    gallery: buildRolePrompt('gallery', sourcePrompts[4], fallback.gallery),
    service: buildRolePrompt('service', sourcePrompts[1], fallback.service)
  };
  const recommendations = buildAssetRecommendations(reports, nearDuplicateCount);
  const visualQuality = buildVisualQualityReport(reports);
  const visualQualityCards = visualQuality.map(item => `<article class="visual-quality-card is-${esc(item.level)}"><b>${esc(item.title)}</b><p>${esc(item.text)}</p></article>`).join('');
  const smartMatches = buildSmartImageMatches(reports);
  const smartMatchCards = smartMatches.map(match => {
    const label = roleLabels[match.role];
    if (!match.best) return `<article class="smart-match"><b>${esc(label)}</b><p>Нет изображений, которые удалось проверить.</p></article>`;
    const item = match.best;
    const scoreLabel = item.score >= 80 ? 'Хорошее техническое соответствие' : item.score >= 60 ? 'Можно использовать после проверки' : 'Лучше подготовить другой кадр';
    return `<article class="smart-match"><div class="smart-match__head"><b>${esc(label)}</b><strong>${item.score}/100</strong></div><p><b>Кандидат:</b> ${esc(item.report.label)} <span class="note">(${item.report.width} × ${item.report.height} px)</span></p><p>${scoreLabel}</p><ul>${item.reasons.map(reason => `<li>${esc(reason)}</li>`).join('')}</ul></article>`;
  }).join('');
  const shotList = buildPhotoShotList(p.niche, p.tier);
  const shotCards = shotList.map((shot,index) => '<article class="photo-shot"><div class="photo-shot__head"><b>'+(index+1)+'. '+esc(shot.title)+'</b><span>'+esc(shot.format)+'</span></div><p><b>Сюжет:</b> '+esc(shot.scene)+'</p><p><b>План и ракурс:</b> '+esc(shot.plan)+'; '+esc(shot.angle)+'.</p><p><b>Свет:</b> '+esc(shot.light)+'</p><p><b>Фон:</b> '+esc(shot.background)+'</p><p><b>Композиция:</b> '+esc(shot.composition)+'</p><p><b>Файл:</b> '+esc(shot.resolution)+'</p></article>').join('');
  const shotListText = formatPhotoShotList(shotList);
  const coverage = ['hero','gallery','service'].map(role => {
    const count = reports.filter(r => r.role === role).length;
    return `<span class="asset-coverage ${count ? 'is-present' : 'is-missing'}">${esc(roleLabels[role])}: ${count ? count + ' шт.' : 'нет'}</span>`;
  }).join('');
  const notes = [];
  if (duplicateCount) notes.push(`Обнаружено ${duplicateCount} точных повторов одного и того же источника. Проверьте, не используется ли один кадр вместо разных ракурсов.`);
  if (nearDuplicateCount) notes.push(`Локальное сравнение обнаружило ${nearDuplicateCount} пар визуально похожих кадров. Это могут быть повторные ракурсы или близкие по композиции изображения — проверьте их вручную.`);
  if (missingRoles.length) notes.push(`Не заполнены роли: ${missingRoles.map(r => roleLabels[r]).join(', ')}. Это не ошибка для каждого типа сайта, но проверьте, нужны ли эти материалы.`);
  const similarityDetails = nearDuplicatePairs.slice(0, 8).map(([a, b, distance]) => `<li>${esc(a.label)} ↔ ${esc(b.label)} (различие hash: ${distance}/64)</li>`).join('');
  const promptCards = Object.entries(prompts).map(([role,prompt]) => `<article class="asset-prompt"><div><b>${esc(roleLabels[role])}</b><p>${esc(prompt)}</p></div><button type="button" data-copy-asset-prompt="${esc(prompt)}">Копировать промпт</button></article>`).join('');
  return `<section class="visual-asset-director" aria-labelledby="visual-asset-title">
    <h3 id="visual-asset-title">Visual Asset Director</h3>
    <p class="note">Сверка состава и визуального задания проекта. Ниша: <b>${esc(p.niche || 'не указана')}</b>; бренд: <b>${esc(p.brand || 'не указан')}</b>. Направление: ${esc(direction)}. Стиль: ${esc(style || 'автоматический')}.</p>
    <div class="asset-coverage-list">${coverage}</div>
    <h4>Smart Image Matching — подбор по техническим параметрам</h4>\n    <p class="note">Система ранжирует уже добавленные фотографии по пропорциям, разрешению, средней яркости и локальной детализации. Балл не означает, что сюжет фотографии подходит нише: содержание и композицию проверяйте глазами.</p>\n    <div class="smart-match-list">${smartMatchCards}</div>\n    <h4>Visual Quality Control — визуальный контроль</h4>
    <p class="note">Локально оцениваются средняя яркость трёх вертикальных зон Hero и разброс яркости фотографий галереи. Это предварительная подсказка, а не измерение WCAG-контраста: итоговую читаемость проверяйте на реальном макете.</p>
    <div class="visual-quality-list">${visualQualityCards}</div>
    <h4>Рекомендации по фотоконтенту</h4>
    <div class="asset-recommendations">${recommendations.map(item => `<article class="asset-recommendation is-${esc(item.level)}"><b>${esc(item.title)}</b><p>${esc(item.text)}</p></article>`).join('')}</div>
    ${similarityDetails ? `<h4>Похожие кадры — проверьте разнообразие</h4><ul class="asset-director-notes">${similarityDetails}</ul>` : ''}
    ${notes.length ? `<ul class="asset-director-notes">${notes.map(n => `<li>${esc(n)}</li>`).join('')}</ul>` : '<p class="image-audit-ok">Повторов источника не обнаружено; все основные роли представлены.</p>'}
    <h4>Photo Art Direction — план фотосессии</h4>\n    <p class="note">Shot list для фотографа: сюжеты, планы, ракурсы, свет, фон, композиция, ориентация и разрешение. Список учитывает нишу и уровень проекта, не выдумывая свойства товара или услуги.</p>\n    <div class="photo-shot-actions"><button type="button" data-copy-photo-shotlist="${esc(shotListText)}">Скопировать весь план фотосъёмки</button></div>\n    <div class="photo-shot-list">${shotCards}</div>\n    <h4>AI Image Director — уточнение арт-дирекшна</h4><p class="note">Дополните промты конкретным сюжетом, настроением и обязательными деталями. Уточнения сохраняются в проекте и учитываются при копировании полного пакета заданий.</p><div class="image-director-brief"><label>Сюжет и объект съёмки<textarea rows="2" maxlength="1200" data-image-brief="subject" placeholder="Какой объект или результат нужно показать?">${esc(state.raw.imageArtDirection?.brief?.subject || '')}</textarea></label><label>Настроение и художественный приём<input type="text" maxlength="500" data-image-brief="mood" value="${esc(state.raw.imageArtDirection?.brief?.mood || '')}" placeholder="Например: тёплый минимализм, мягкий утренний свет"></label><label>Что обязательно показать<textarea rows="2" maxlength="800" data-image-brief="mustShow" placeholder="Реальные детали, материал, ракурс, окружение">${esc(state.raw.imageArtDirection?.brief?.mustShow || '')}</textarea></label><label>Чего избегать<textarea rows="2" maxlength="800" data-image-brief="avoid" placeholder="Лишний декор, вымышленные детали, надписи…">${esc(state.raw.imageArtDirection?.brief?.avoid || '')}</textarea></label><div class="image-director-actions"><button type="button" data-image-director="copy">Скопировать полный пакет промтов</button><button type="button" data-image-director="download">Скачать пакет (.txt)</button></div></div>
     <h4>Задания на замену или новую съёмку</h4>
    <p class="note">Промпты учитывают нишу и дизайн-направление проекта. Перед публикацией проверьте, что изображение действительно показывает ваш товар, услугу, помещение или команду.</p>
    <div class="asset-prompt-list">${promptCards}</div>
    <p class="note">Проверка не видит семантическое содержание фотографии и не может подтвердить соответствие сюжета нише. Локальное сравнение похожести работает для встроенных в проект изображений; внешние URL не анализируются по пикселям из-за ограничений безопасности браузера. Технические признаки и повторы — ориентир, визуальную релевантность подтверждает человек.</p>
  </section>`;
}

function parseRgb(color) {
  const match = String(color || '').match(/rgba?\\(([^)]+)\\)/i);
  if (!match) return null;
  const values = match[1].split(',').map(v => Number.parseFloat(v.trim()));
  if (values.length < 3 || values.slice(0,3).some(v => !Number.isFinite(v)) || (values.length > 3 && values[3] < .999)) return null;
  return values.slice(0,3).map(v => Math.max(0,Math.min(255,v)));
}
function relativeLuminance(rgb) {
  const channels = rgb.map(v => { const n = v / 255; return n <= .04045 ? n / 12.92 : ((n + .055) / 1.055) ** 2.4; });
  return .2126 * channels[0] + .7152 * channels[1] + .0722 * channels[2];
}
function contrastRatio(a,b) {
  if (!a || !b) return null;
  const values = [relativeLuminance(a),relativeLuminance(b)].sort((x,y) => y-x);
  return (values[0] + .05) / (values[1] + .05);
}
function auditHeroReadability() {
  const frame = $('#frame');
  const doc = frame?.contentDocument;
  if (!doc?.body) return [{level:'manual',title:'Предпросмотр недоступен',text:'Сначала дождитесь загрузки страницы в окне предпросмотра.'}];
  const originalWidth = frame.style.width;
  const originalHeight = frame.style.height;
  const originalMaxWidth = frame.style.maxWidth;
  const checks = [];
  const viewports = [{width:320,label:'Телефон 320 px'},{width:360,label:'Телефон 360 px'},{width:375,label:'Телефон 375 px'},{width:390,label:'Телефон 390 px'},{width:768,label:'Планшет 768 px'},{width:1024,label:'Ноутбук 1024 px'},{width:1280,label:'Компьютер 1280 px'}];
  const rectsOverlap = (a,b) => a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;
  // Проверяем именно фотографию Hero, а не все изображения страницы.
  // SVG-мотив без фотографии допустим для части архитектур и не считается ошибкой.
  const heroImages = [...doc.querySelectorAll('.hero img')];
  if (!heroImages.length) {
    checks.push({level:'manual',title:'Hero без фотографии',text:'В первом экране не найдено img. Это допустимо для графической концепции; если нужна фотография, добавьте её в поле «Изображение первого экрана».'});
  }
  heroImages.forEach((img,index) => {
    const label = 'Hero-фото' + (heroImages.length > 1 ? ' ' + (index + 1) : '');
    if (!img.complete) checks.push({level:'manual',title:label + ': загрузка не завершена',text:'Браузер ещё загружает изображение. Повторите QA после завершения загрузки.'});
    else if (img.naturalWidth === 0) checks.push({level:'check',title:label + ': изображение не загрузилось',text:'Браузер не получил изображение. Проверьте URL, доступность файла и формат.'});
    else {
      checks.push({level:'good',title:label + ': изображение загружено',text:'Исходный размер: ' + img.naturalWidth + ' × ' + img.naturalHeight + ' px.'});
      // Проверка фактического размера выполняется отдельно для каждого viewport ниже.
    }
    if (!img.hasAttribute('alt')) checks.push({level:'check',title:label + ': отсутствует ALT',text:'Добавьте текстовое описание фотографии. Для смыслового изображения пустой alt нежелателен.'});
    else if (!img.getAttribute('alt').trim()) checks.push({level:'check',title:label + ': пустой ALT',text:'Hero-фотография помечена как декоративная. Если она передаёт содержание, добавьте краткое описание.'});
    if (img.getAttribute('loading') === 'lazy') checks.push({level:'check',title:label + ': отложенная загрузка',text:'Главное изображение находится на первом экране. Уберите loading="lazy", чтобы не задерживать его появление.'});
    if (img.getAttribute('fetchpriority') !== 'high') checks.push({level:'manual',title:label + ': приоритет загрузки не повышен',text:'Проверьте, стоит ли задать fetchpriority="high" для главной фотографии. Это рекомендация, а не измерение скорости.'});
  });
  try {
    for (const viewport of viewports) {
      frame.style.width = viewport.width + 'px';
      frame.style.maxWidth = 'none';
      const actualWidth = doc.defaultView.innerWidth;
      if (!Number.isFinite(actualWidth) || Math.abs(actualWidth - viewport.width) > 2) {
        checks.push({level:'manual',title:viewport.label + ': ширина тестового окна не подтверждена',text:'Не удалось установить фактическую ширину предпросмотра ' + viewport.width + ' px. Проверка этого размера пропущена, чтобы не выдавать результат другого viewport за точный.'});
        continue;
      }
      heroImages.forEach((img,index) => {
        if (!img.complete || img.naturalWidth === 0) return;
        const rect = img.getBoundingClientRect();
        const dpr = Math.max(1, Number(doc.defaultView.devicePixelRatio) || 1);
        if (rect.width > 0 && rect.height > 0 && (img.naturalWidth + 1 < rect.width * dpr || img.naturalHeight + 1 < rect.height * dpr)) {
          const label = 'Hero-фото' + (heroImages.length > 1 ? ' ' + (index + 1) : '');
          checks.push({level:'check',title:viewport.label + ': ' + label + ' — возможно недостаточно разрешения',text:'Исходник ' + img.naturalWidth + ' × ' + img.naturalHeight + ' px отображается примерно в ' + Math.round(rect.width) + ' × ' + Math.round(rect.height) + ' CSS px при DPR ' + dpr + '. Проверьте резкость на этом размере экрана.'});
        }
      });
      const heading = doc.querySelector('.hero h1');
      const lede = doc.querySelector('.hero .lede');
      const button = doc.querySelector('.hero .actions .ds-button, .hero .ds-button');
      if (!heading) {
        checks.push({level:'manual',title:viewport.label,text:'Заголовок первого экрана не найден — проверьте структуру Hero.'});
        continue;
      }
      const headingStyle = doc.defaultView.getComputedStyle(heading);
      const buttonStyle = button ? doc.defaultView.getComputedStyle(button) : null;
      const headingRect = heading.getBoundingClientRect();
      const ledeRect = lede?.getBoundingClientRect();
      const buttonRect = button?.getBoundingClientRect();
      if (heading.scrollWidth > heading.clientWidth + 1) checks.push({level:'check',title:viewport.label + ': заголовок может обрезаться',text:'Ширина текста превышает доступную ширину блока. Уменьшите размер, измените перенос или расширьте контейнер.'});
      if (lede && buttonRect && ledeRect && rectsOverlap(ledeRect,buttonRect)) checks.push({level:'check',title:viewport.label + ': текст пересекается с CTA',text:'Описание и кнопка занимают пересекающиеся области. Проверьте отступы и вертикальное расположение.'});
      if (button && (buttonRect.width < 44 || buttonRect.height < 44)) checks.push({level:'check',title:viewport.label + ': малая область нажатия',text:'Основная кнопка меньше ориентира 44 × 44 px. Увеличьте высоту или внутренние отступы.'});
      const buttonBg = parseRgb(buttonStyle?.backgroundColor);
      const buttonFg = parseRgb(buttonStyle?.color);
      const buttonContrast = contrastRatio(buttonFg,buttonBg);
      if (button && buttonContrast !== null) checks.push({level:buttonContrast >= 4.5 ? 'good' : 'check',title:viewport.label + ': контраст кнопки ' + buttonContrast.toFixed(2) + ':1',text:buttonContrast >= 4.5 ? 'Цвет текста и сплошной фон кнопки проходят ориентир WCAG AA для обычного текста.' : 'Контраст текста кнопки ниже 4.5:1. Усильте различие цветов.'});
      else if (button) checks.push({level:'manual',title:viewport.label + ': фон кнопки сложный или прозрачный',text:'Автоматически измерить пару цветов нельзя. Проверьте контраст кнопки на реальном фоне.'});
      const headingBg = parseRgb(headingStyle.backgroundColor);
      const headingFg = parseRgb(headingStyle.color);
      const headingContrast = contrastRatio(headingFg,headingBg);
      if (headingContrast !== null && headingStyle.backgroundColor !== 'rgba(0, 0, 0, 0)') checks.push({level:headingContrast >= 4.5 ? 'good' : 'check',title:viewport.label + ': контраст заголовка ' + headingContrast.toFixed(2) + ':1',text:headingContrast >= 4.5 ? 'Контраст текста относительно собственного сплошного фона проходит ориентир WCAG AA.' : 'Контраст заголовка ниже 4.5:1 относительно его фона.'});
      else checks.push({level:'manual',title:viewport.label + ': проверить заголовок на фотографии',text:'У заголовка прозрачный фон или под ним изображение/градиент. Проверка по одному цвету невозможна — оцените читаемость на самом кадре.'});
      if (headingRect.width <= 0 || headingRect.height <= 0) checks.push({level:'check',title:viewport.label + ': заголовок не виден',text:'Проверьте скрытие, позиционирование и размеры первого экрана.'});
    }
  } catch (error) {
    checks.push({level:'manual',title:'Не удалось завершить проверку',text:'Предпросмотр изменил состояние во время анализа. Запустите проверку ещё раз.'});
  } finally {
    frame.style.width = originalWidth;
    frame.style.height = originalHeight;
    frame.style.maxWidth = originalMaxWidth;
  }
  return checks;
}
function renderHeroReadabilityChecks() {
  const host = $('#hero-readability-results');
  if (!host) return;
  const checks = qaRunResults.hero = auditHeroReadability();
  qaRunTimes.hero = Date.now();
  host.innerHTML = checks.map(item => '<article class="visual-quality-card is-' + esc(item.level) + '"><b>' + esc(item.title) + '</b><p>' + esc(item.text) + '</p></article>').join('');
  renderQaOverview();
}


function previewAccessibleName(el, doc) {
  if (!el) return '';
  const clean = value => String(value || '').replace(/\s+/g, ' ').trim();
  const referenced = (el.getAttribute('aria-labelledby') || '').trim().split(/\s+/).filter(Boolean)
    .map(id => doc.getElementById(id)).filter(Boolean)
    .map(node => node.textContent || '').join(' ');
  if (clean(referenced)) return clean(referenced);
  const ariaLabel = clean(el.getAttribute('aria-label'));
  if (ariaLabel) return ariaLabel;
  if (el.labels && el.labels.length) {
    const labels = [...el.labels].map(label => label.textContent || '').join(' ');
    if (clean(labels)) return clean(labels);
  }
  if (el.tagName === 'IMG') return clean(el.getAttribute('alt'));
  if (el.tagName === 'INPUT' && el.type === 'image') return clean(el.getAttribute('alt'));
  if (el.tagName === 'INPUT' && ['button','submit','reset'].includes(el.type)) return clean(el.value);
  const content = [
    typeof el.innerText === 'string' ? el.innerText : (el.textContent || ''),
    ...[...(el.querySelectorAll?.('img[alt]') || [])].map(img => img.getAttribute('alt') || ''),
    ...[...(el.querySelectorAll?.('svg title') || [])].map(title => title.textContent || ''),
  ].join(' ');
  if (clean(content)) return clean(content);
  return clean(el.getAttribute('title'));
}

const qaRunResults = { content: null, responsive: null, hero: null };
const qaRunTimes = { content: null, responsive: null, hero: null };
function qaCheckStatus(items, checkedAt) {
  if (!items) return { level: 'manual', status: 'Не проверено', detail: 'Проверка ещё не запускалась.', notRun: true };
  const time = checkedAt ? new Date(checkedAt).toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' }) : '';
  const suffix = time ? ` Запуск: ${time}.` : '';
  const failed = items.filter(item => item.level === 'error');
  const warnings = items.filter(item => item.level === 'check');
  const manual = items.filter(item => item.level === 'manual');
  if (failed.length) return { level: 'check', status: 'Есть ошибки', detail: `Ошибок: ${failed.length}; замечаний: ${warnings.length}.${suffix}` };
  if (warnings.length) return { level: 'check', status: 'Нужны исправления', detail: `Замечаний: ${warnings.length}; ручных проверок: ${manual.length}.${suffix}` };
  if (manual.length) return { level: 'manual', status: 'Нужен просмотр', detail: `Ручных проверок: ${manual.length}; автоматических замечаний нет.${suffix}` };
  return { level: 'good', status: 'Пройдена', detail: `Автоматические проверки не нашли замечаний.${suffix}` };
}
function renderQaOverview() {
  const host = $('#qa-overview-results');
  if (!host || !result) return;
  const audit = result.audit;
  const staticState = audit.errors.length
    ? { level: 'check', status: 'Есть ошибки', detail: `Ошибок: ${audit.errors.length}; предупреждений: ${audit.warnings.length}.` }
    : audit.warnings.length
      ? { level: 'check', status: 'Нужен просмотр', detail: `Предупреждений: ${audit.warnings.length}.` }
      : { level: 'good', status: 'Пройдена', detail: 'Статическая проверка генератора без ошибок и предупреждений.' };
  const rows = [
    ['Сборка и статический аудит', staticState],
    ['Контент, ссылки и действия', qaCheckStatus(qaRunResults.content, qaRunTimes.content)],
    ['Адаптивность и доступность', qaCheckStatus(qaRunResults.responsive, qaRunTimes.responsive)],
    ['Первый экран и читаемость', qaCheckStatus(qaRunResults.hero, qaRunTimes.hero)],
  ];
  host.innerHTML = rows.map(([label, state]) => `<article class="qa-overview__item is-${state.level}"><span>${esc(label)}</span><b>${esc(state.status)}</b><small>${esc(state.detail)}</small></article>`).join('');
  const states = rows.map(([, state]) => state);
  const overall = states.some(state => state.level === 'check')
    ? { level: 'check', text: 'Найдены замечания. Исправьте их и повторите проверки.' }
    : states.some(state => state.notRun)
      ? { level: 'manual', text: 'Проверки не завершены: запустите остальные проверки для полной картины.' }
      : states.some(state => state.level === 'manual')
        ? { level: 'manual', text: 'Автоматические проверки выполнены; остались пункты для ручной оценки.' }
        : { level: 'good', text: 'Все запущенные проверки пройдены без автоматических замечаний.' };
  const overallHost = $('#qa-overall-results');
  if (overallHost) overallHost.innerHTML = `<b class="is-${overall.level}">${esc(overall.text)}</b>`;
}
function auditResponsiveLayoutAndAccessibility() {
  const frame = $('#frame');
  const doc = frame?.contentDocument;
  if (!doc?.body) return [{level:'manual',title:'Предпросмотр недоступен',text:'Сначала дождитесь загрузки страницы в окне предпросмотра.'}];
  const originalWidth = frame.style.width;
  const originalHeight = frame.style.height;
  const originalMaxWidth = frame.style.maxWidth;
  const results = [];
  const sizes = [{width:320,label:'Телефон 320 px'},{width:360,label:'Телефон 360 px'},{width:375,label:'Телефон 375 px'},{width:390,label:'Телефон 390 px'},{width:768,label:'Планшет 768 px'},{width:1024,label:'Ноутбук 1024 px'},{width:1280,label:'Компьютер 1280 px'}];
  const visible = el => {
    const style = doc.defaultView.getComputedStyle(el);
    const rect = el.getBoundingClientRect();
    return style.display !== 'none' && style.visibility !== 'hidden' && Number(style.opacity) !== 0 && rect.width > 0 && rect.height > 0;
  };
  const hasName = el => Boolean(previewAccessibleName(el, doc));
  const intersects = (a,b) => a.left < b.right - 2 && a.right > b.left + 2 && a.top < b.bottom - 2 && a.bottom > b.top + 2;
  try {
    for (const size of sizes) {
      frame.style.width = size.width + 'px';
      frame.style.maxWidth = 'none';
      const viewportWidth = doc.defaultView.innerWidth;
      if (!Number.isFinite(viewportWidth) || Math.abs(viewportWidth - size.width) > 2) {
        results.push({level:'manual',title:size.label + ': ширина тестового окна не подтверждена',text:'Не удалось установить фактическую ширину предпросмотра ' + size.width + ' px. Проверки для этого размера пропущены, чтобы не выдавать результаты другого viewport за точные.'});
        continue;
      }
      const root = doc.documentElement;
      const body = doc.body;
      const pageWidth = Math.max(root.scrollWidth,body.scrollWidth);
      if (pageWidth > viewportWidth + 2) results.push({level:'check',title:size.label + ': горизонтальная прокрутка',text:'Контент шире окна на ' + (pageWidth - viewportWidth) + ' px. Проверьте фиксированные ширины, длинные строки и сетки.'});
      else results.push({level:'good',title:size.label + ': ширина страницы',text:'Горизонтальное переполнение на уровне документа не обнаружено.'});
      const controls = [...doc.querySelectorAll('a[href],button,input,select,textarea,[role="button"],[tabindex]')].filter(visible);
      const unnamed = controls.filter(el => !hasName(el));
      if (unnamed.length) results.push({level:'check',title:size.label + ': элементы без доступного имени',text:'Найдено ' + unnamed.length + ' ссылок или элементов управления без видимого текста, подписи, aria-label или title.'});
      const smallTargets = controls.filter(el => {
        const r = el.getBoundingClientRect();
        return r.width < 44 || r.height < 44;
      });
      if (smallTargets.length) results.push({level:'manual',title:size.label + ': маленькие интерактивные области',text:smallTargets.length + ' элементов меньше рекомендуемого ориентира 44 × 44 px. Это не само по себе доказательство нарушения WCAG 2.2 AA: учитывайте применимые исключения и расстояние между целями.'});
      const offscreen = controls.filter(el => {
        const r = el.getBoundingClientRect();
        return r.right < 0 || r.left > viewportWidth || r.bottom < 0;
      });
      if (offscreen.length) results.push({level:'check',title:size.label + ': элементы за пределами экрана',text:offscreen.length + ' интерактивных элементов находятся за видимой областью. Проверьте меню, CTA и горизонтальные списки.'});
      const overlapping = [];
      const candidates = controls
        .filter(el => el.tagName !== 'INPUT' || !['hidden','checkbox','radio'].includes(el.type))
        .map(el => ({el,rect:el.getBoundingClientRect()}))
        .sort((a,b) => a.rect.left - b.rect.left);
      const active = [];
      for (const current of candidates) {
        for (let i=active.length-1;i>=0;i--) {
          if (active[i].rect.right <= current.rect.left + 2) active.splice(i,1);
        }
        for (const previous of active) {
          if (previous.el.contains(current.el) || current.el.contains(previous.el)) continue;
          if (intersects(previous.rect,current.rect)) overlapping.push([previous.el,current.el]);
        }
        active.push(current);
      }
      if (overlapping.length) results.push({level:'check',title:size.label + ': пересечение интерактивных элементов',text:'Обнаружено ' + overlapping.length + ' пар пересекающихся ссылок и элементов управления. Проверьте, не мешают ли они друг другу нажиматься.'});
      const unlabeledFields = [...doc.querySelectorAll('input:not([type="hidden"]):not([type="submit"]),select,textarea')].filter(visible).filter(el => !hasName(el));
      if (unlabeledFields.length) results.push({level:'check',title:size.label + ': поля без подписи',text:'Найдено ' + unlabeledFields.length + ' видимых полей без label, aria-label или title.'});
    }
    const focusableControls = [...doc.querySelectorAll('a[href],button,input,select,textarea,[role="button"],[tabindex]')].filter(visible);
    if (focusableControls.length) results.push({level:'manual',title:'Проверить клавиатурный фокус',text:'Для ' + focusableControls.length + ' видимых интерактивных элементов требуется ручная проверка навигацией клавишей Tab: убедитесь, что :focus-visible заметен и порядок фокуса логичен. Отсутствие outline в обычном состоянии не считается ошибкой.'});
  } catch {
    results.push({level:'manual',title:'Проверка прервана',text:'Предпросмотр обновился во время диагностики. Запустите проверку ещё раз.'});
  } finally {
    frame.style.width = originalWidth;
    frame.style.height = originalHeight;
    frame.style.maxWidth = originalMaxWidth;
  }
  if (!results.length) results.push({level:'manual',title:'Нет результатов',text:'Не удалось собрать диагностические данные.'});
  return results;
}
function renderResponsiveAccessibilityChecks() {
  const host = $('#responsive-a11y-results');
  if (!host) return;
  const checks = qaRunResults.responsive = auditResponsiveLayoutAndAccessibility();
  qaRunTimes.responsive = Date.now();
  host.innerHTML = checks.map(item => '<article class="visual-quality-card is-' + esc(item.level) + '"><b>' + esc(item.title) + '</b><p>' + esc(item.text) + '</p></article>').join('');
  renderQaOverview();
}


function auditSiteContentAndInteractions() {
  const doc = $('#frame')?.contentDocument;
  if (!doc?.body) return [{level:'manual',title:'Предпросмотр недоступен',text:'Сначала дождитесь загрузки готовой страницы в окне предпросмотра.'}];
  const results = [];
  const add = (level,title,text) => results.push({level,title,text});
  const visible = el => { const s=doc.defaultView.getComputedStyle(el),r=el.getBoundingClientRect(); return s.display!=='none'&&s.visibility!=='hidden'&&Number(s.opacity)!==0&&r.width>0&&r.height>0; };
  const nameOf = el => previewAccessibleName(el, doc);
  const ids = new Set([...doc.querySelectorAll('[id]')].map(el=>el.id));
  const images = [...doc.querySelectorAll('img')];
  const broken = images.filter(img=>img.complete&&img.naturalWidth===0);
  const pending = images.filter(img=>!img.complete);
  if(broken.length) add('check','Изображения не загрузились','Не удалось загрузить '+broken.length+' из '+images.length+' изображений. Проверьте URL, формат и доступ к файлам.');
  else if(images.length) add('good','Изображения загружены','Браузер подтвердил загрузку '+(images.length-pending.length)+' из '+images.length+' изображений.');
  else add('manual','Изображения отсутствуют','На странице нет элементов img. Проверьте, требуется ли фотографии место в этой концепции.');
  if(pending.length) add('manual','Изображения ещё загружаются',pending.length+' изображений не завершили загрузку. Повторите проверку позже.');
  const missingAlt=images.filter(img=>!img.hasAttribute('alt')), emptyAlt=images.filter(img=>img.hasAttribute('alt')&&!img.getAttribute('alt').trim());
  if(missingAlt.length) add('check','Нет атрибута ALT',missingAlt.length+' изображений не имеют alt. Добавьте описание смысловым изображениям; декоративным задайте alt="".');
  else add('good','ALT-атрибуты присутствуют','У всех '+images.length+' изображений есть alt. Пустой alt допустим для декоративной графики.');
  if(emptyAlt.length) add('manual','Проверить пустые ALT',emptyAlt.length+' изображений имеют alt="". Это правильно для декора, но проверьте, не скрывает ли описание важные фотографии.');
  const links=[...doc.querySelectorAll('a')], invalid=[], missingAnchors=[], external=[];
  for(const link of links){
    const href=(link.getAttribute('href')||'').trim();
    if(!href||href==='#'||href.toLowerCase().startsWith('javascript:')){invalid.push(href||'(пусто)');continue;}
    if(href.startsWith('#')) { try { if(!ids.has(decodeURIComponent(href.slice(1)))) missingAnchors.push(href); } catch { missingAnchors.push(href); } }
    if(href.startsWith('http://')||href.startsWith('https://')) { try { const u=new URL(href,doc.baseURI); if(['http:','https:'].includes(u.protocol)) external.push(href); else invalid.push(href); } catch { invalid.push(href); } }
  }
  if(invalid.length) add('check','Пустые или небезопасные ссылки',invalid.length+' ссылок имеют пустой href, href="#" или javascript:. Исправьте назначение.');
  else add('good','Формат ссылок проверен','Пустые ссылки и схема javascript: не обнаружены.');
  if(missingAnchors.length) add('check','Не найдены якорные разделы',missingAnchors.length+' ссылок ведут к отсутствующим id: '+[...new Set(missingAnchors)].slice(0,5).join(', '));
  else add('good','Внутренние якоря существуют','Все проверенные ссылки на #раздел ведут к существующим id.');
  if(external.length) add('manual','Внешние адреса требуют проверки','Формат '+external.length+' внешних URL корректен. Доступность серверов и конечных страниц не проверялась.');
  const ctas=[...doc.querySelectorAll('[data-cta],.ds-button,button')].filter(visible);
  const unnamed=ctas.filter(el=>!nameOf(el)), disabled=ctas.filter(el=>el.disabled||el.getAttribute('aria-disabled')==='true'), dead=ctas.filter(el=>el.tagName==='A'&&(!el.getAttribute('href')||el.getAttribute('href')==='#'));
  if(ctas.length) add('good','CTA найдены','В предпросмотре обнаружено '+ctas.length+' видимых элементов действия.');
  else add('manual','CTA не найдены','Не обнаружены видимые кнопки и элементы с data-cta. Проверьте целевой сценарий страницы.');
  if(unnamed.length) add('check','CTA без названия',unnamed.length+' кнопок не имеют доступного текстового имени.');
  if(disabled.length) add('check','Неактивные CTA',disabled.length+' кнопок отключены или имеют aria-disabled="true".');
  if(dead.length) add('check','CTA без рабочего назначения',dead.length+' ссылок-кнопок не имеют назначения или ведут на #.');
  const forms=[...doc.querySelectorAll('form')];
  if(!forms.length) add('manual','Формы не обнаружены','На странице нет form. Если заявки должны собираться через контакты или мессенджер, проверьте этот сценарий отдельно.');
  forms.forEach((form,index)=>{
    const controls=[...form.querySelectorAll('input:not([type="hidden"]):not([type="submit"]),select,textarea,button[type="submit"]')];
    const unlabeled=controls.filter(el=>!el.disabled&&!el.getAttribute('aria-label')&&!el.getAttribute('title')&&!(el.labels&&[...el.labels].length));
    const action=(form.getAttribute('action')||'').trim(), method=(form.getAttribute('method')||'get').toLowerCase();
    if(!controls.length) add('check','Форма '+(index+1)+': нет полей','Форма не содержит пользовательских полей или кнопки отправки.');
    else add('good','Форма '+(index+1)+': поля обнаружены','Элементов формы: '+controls.length+'; обязательных: '+controls.filter(el=>el.required).length+'.');
    if(unlabeled.length) add('check','Форма '+(index+1)+': поля без подписи',unlabeled.length+' полей не связаны с label и не имеют aria-label/title.');
    if(!action) add('manual','Форма '+(index+1)+': адрес отправки не задан','Атрибут action пуст. Проверьте обработчик формы и фактическую доставку заявки.');
    else if(action.toLowerCase().startsWith('javascript:')) add('check','Форма '+(index+1)+': небезопасный action','У формы указан javascript: в action.');
    else add('manual','Форма '+(index+1)+': доставка не подтверждена','Указан action и метод '+method.toUpperCase()+', но реальная отправка и получение заявки не тестировались.');
    if(!['get','post','dialog'].includes(method)) add('check','Форма '+(index+1)+': неизвестный метод','Проверьте атрибут method формы.');
  });
  return results.length?results:[{level:'manual',title:'Нет результатов',text:'Не удалось собрать диагностические данные.'}];
}
function renderSiteContentInteractionChecks() {
  const host=$('#site-content-qa-results'); if(!host) return;
  const checks = qaRunResults.content = auditSiteContentAndInteractions();
  qaRunTimes.content = Date.now();
  host.innerHTML=checks.map(item=>'<article class="visual-quality-card is-'+esc(item.level)+'"><b>'+esc(item.title)+'</b><p>'+esc(item.text)+'</p></article>').join('');
  renderQaOverview();
}

function renderAiDesignReview() {
  const root = $('#ai-design-review-results');
  if (!root) return;
  if (aiDesignReviewLoading) {
    root.innerHTML = '<p class="note">AI Design Director анализирует проект…</p>';
    return;
  }
  if (!aiDesignReview) {
    root.innerHTML = '<p class="note">AI-рекомендации появятся здесь. Они не применяются автоматически.</p>';
    return;
  }
  const items = aiDesignReview.recommendations || [];
  root.innerHTML = items.length ? items.map((item, index) => {
    const patch = item.patch && Object.keys(item.patch).length;
    return '<article class="visual-quality-card is-' + esc(item.priority) + '"><b>' + esc(item.title) + '</b><p>' + esc(item.reason) + '</p><p>' + esc(item.action) + '</p>' +
      (patch ? '<button type="button" data-apply-ai-review="' + index + '">Применить предложенный текст</button>' : '<span class="note">Рекомендация без готового изменения</span>') +
      '</article>';
  }).join('') : '<p class="note">AI не нашёл дополнительных рекомендаций.</p>';
}
function renderAudit() {
  const a = result.audit;
  qaRunResults.content = qaRunResults.responsive = qaRunResults.hero = null;
  qaRunTimes.content = qaRunTimes.responsive = qaRunTimes.hero = null;
  const badge = $('#audit-badge');
  badge.textContent = a.ok ? '✓' : a.errors.length; badge.className = 'badge ' + (a.ok ? 'ok' : 'err');
  $('#view-audit').innerHTML = `<section class="qa-overview" aria-labelledby="qa-overview-title"><h3 id="qa-overview-title">Сводка QA текущей версии</h3><p class="note">Незапущенные проверки отмечены отдельно. Результаты ручных проверок относятся к текущему предпросмотру.</p><div id="qa-overall-results" class="qa-overview__overall" role="status" aria-live="polite"></div><div id="qa-overview-results" class="qa-overview__grid" aria-live="polite"></div></section><section class="ai-design-review"><h3>AI Design Director</h3><p class="note">Нейросеть оценивает предложение, структуру и тексты сайта. Каждое изменение можно отдельно проверить и применить вручную.</p><button type="button" data-run-ai-design-review>Запустить AI-аудит дизайна и контента</button><div id="ai-design-review-results" class="visual-quality-list" aria-live="polite"></div></section><section class="site-content-qa"><h3>Site Content & Interaction QA</h3><p class="note">Проверяет загрузку изображений, ALT-тексты, ссылки и якоря, видимые CTA, поля и настройки форм. Внешние сайты и фактическая доставка заявок сетевым запросом не проверяются.</p><button type="button" data-run-site-content-qa>Проверить контент, ссылки и действия</button><div id="site-content-qa-results" class="visual-quality-list" aria-live="polite"><p class="note">Нажмите кнопку для проверки текущей страницы.</p></div></section><section class="responsive-a11y"><h3>Responsive Layout & Accessibility QA</h3><p class="note">Проверяет горизонтальное переполнение, пересечения элементов управления, доступные имена, подписи полей, область нажатия и элементы за экраном на телефонах 320, 360 и 390 px, планшете 768 px, ноутбуке 1024 px и компьютере 1280 px.</p><button type="button" data-run-responsive-a11y>Проверить адаптивность и доступность</button><div id="responsive-a11y-results" class="visual-quality-list" aria-live="polite"><p class="note">Нажмите кнопку для диагностики текущего предпросмотра.</p></div></section><section class="hero-readability"><h3>Hero Readability QA</h3><p class="note">Проверяет заголовок, описание, основную кнопку и контраст кнопки на ширинах 320, 360, 390, 768, 1024 и 1280 px. Если под текстом фотография или градиент, контраст заголовка требует визуальной проверки.</p><button type="button" data-run-hero-readability>Проверить Hero на 6 размерах</button><div id="hero-readability-results" class="visual-quality-list" aria-live="polite"><p class="note">Нажмите кнопку, чтобы выполнить проверку готового предпросмотра.</p></div></section><p class="summary ${a.ok ? 'ok' : 'err'}">${a.ok ? `Проверка пройдена. Предупреждений: ${a.warnings.length}.` : `Проверка не пройдена. Ошибок: ${a.errors.length}, предупреждений: ${a.warnings.length}.`}</p>
<ul class="checks">${[...a.errors, ...a.warnings, ...a.checks.filter(c => c.level === 'ok')].map(c => `<li class="${c.level}"><span>${esc(c.message)}</span></li>`).join('')}</ul>
<h2 class="audit-section-title">Performance & Core Web Vitals</h2><p class="note">Статическая проверка веса HTML, встроенных изображений и атрибутов загрузки. Это технические индикаторы, а не измерение LCP, INP или CLS.</p>
<h2 class="audit-section-title">Image SEO & Accessibility</h2><p class="note">Проверка ALT-текстов, SEO-метаданных и доступности изображений.</p><h3 class="audit-section-title">Image Intelligence — проверка фотографий</h3><div id="image-intelligence" aria-live="polite"></div>
<p class="note" style="margin-top:16px">Статическая проверка не заменяет просмотр на реальных устройствах: используйте переключатель ширины 320 / 768 в предпросмотре.</p>`;
  renderImageIntelligence();
  renderQaOverview();
  renderAiDesignReview();
}

function renderRegistry() {
  const badge = $('#registry-badge');
  badge.textContent = state.library.length || ''; badge.className = 'badge n';
  const fp = result.concept.uniquenessCheck.fingerprint;
  $('#view-registry').innerHTML = state.library.length ? `
<p class="note">Проекты в порядке сохранения. Новая генерация сравнивается с двумя последними: нельзя одновременно повторять архитектуру, расположение визуала и характер типографики.</p>
<table><thead><tr><th>Проект</th><th>Архитектура</th><th>Сходство с текущим</th><th></th></tr></thead><tbody>${state.library.map((l, i) => {
    const s = l.entry.id === result.project.id ? null : similarity(fp, l.entry.fingerprint);
    return `<tr><td><b>${esc(l.entry.brand)}</b></td><td>${esc(ARCHETYPES[l.entry.fingerprint.archetype]?.name || '')}</td><td>${s === null ? '<span class="note">это текущий проект</span>' : `<span class="meter"><i style="width:${s * 100}%"></i></span>${Math.round(s * 100)}%`}</td><td><button type="button" data-load="${i}">Открыть</button> <button type="button" data-del="${i}" aria-label="Удалить ${esc(l.entry.brand)} из реестра">Удалить</button></td></tr>`;
  }).join('')}</tbody></table>` : '<p class="note">Реестр пуст. Кнопка «В реестр» сохраняет проект и его визуальный «отпечаток» в этом браузере — следующие проекты будут проверяться на шаблонность относительно него.</p>';
  $('#view-registry').insertAdjacentHTML('beforeend', `
    <section class="project-history" aria-labelledby="project-history-title">
      <div class="project-history__head"><div><h3 id="project-history-title">История версий текущего проекта</h3><p class="note">Снимки сохраняются отдельно в браузере. Можно восстановить или сравнить любую из последних 10 версий.</p></div></div>
      <div class="project-history__save"><label for="history-label">Название версии <span class="note">(необязательно)</span></label><input id="history-label" maxlength="80" placeholder="Например: До изменения главного экрана"><button type="button" data-history-save>Сохранить версию</button></div>
      <div id="project-history-list" aria-live="polite"><p class="note">Загружаем историю…</p></div>
      <div id="project-history-diff" aria-live="polite"></div>
    </section>`);
  renderProjectHistory();
}
async function renderProjectHistory() {
  const host = $('#project-history-list');
  if (!host || !result) return;
  const requestId = ++projectHistoryRenderVersion;
  host.innerHTML = '<p class="note">Загружаем историю версий…</p>';
  try {
    const versions = await listProjectVersions(result.project.id);
    if (requestId !== projectHistoryRenderVersion || !host.isConnected) return;
    host.innerHTML = versions.length ? '<div class="project-history__list">' + versions.map(version => {
      const date = new Date(version.createdAt);
      const stamp = Number.isNaN(date.getTime()) ? 'Дата неизвестна' : date.toLocaleString('ru-RU');
      const label = version.label || 'Сохранённая версия';
      return '<article class="project-history__item"><div class="project-history__meta"><b>' + esc(label) + '</b><small>' + esc(stamp) + '</small></div><div class="project-history__actions"><button type="button" data-history-compare="' + esc(version.id) + '">Сравнить</button><button type="button" data-history-restore="' + esc(version.id) + '">Восстановить</button><button type="button" data-history-delete="' + esc(version.id) + '" aria-label="Удалить версию ' + esc(label) + '">Удалить</button></div></article>';
    }).join('') + '</div>' : '<p class="project-history__empty">Сохранённых версий пока нет. Создайте первый снимок перед крупными изменениями.</p>';
  } catch (error) {
    if (requestId === projectHistoryRenderVersion) host.innerHTML = '<p class="project-history__error">История версий недоступна: ' + esc(error.message || 'ошибка IndexedDB') + '</p>';
  }
}


// ---------- События ----------
function toast(msg) {
  // Пока последнее сохранение не удалось, любое сообщение об успехе дополняется предупреждением.
  if (persistFailed && msg !== PERSIST_ERROR && !msg.includes(PERSIST_PENDING) && !msg.includes(PERSIST_ERROR)) msg = `${msg}. ${persistBackupFailed ? PERSIST_ERROR : PERSIST_PENDING}`;
  const t = $('#toast'); t.textContent = msg; t.classList.add('show'); clearTimeout(toast.t); toast.t = setTimeout(() => t.classList.remove('show'), 2600); }
function load(raw, message) {
  const hasAttachedAnalysis = raw && Object.prototype.hasOwnProperty.call(raw, '__udsAnalysis');
  const attachedAnalysis = hasAttachedAnalysis ? raw.__udsAnalysis : undefined;
  const cleanRaw = raw && typeof raw === 'object' ? { ...raw } : raw;
  if (cleanRaw && typeof cleanRaw === 'object') delete cleanRaw.__udsAnalysis;
  if (cleanRaw && Object.hasOwn(cleanRaw,'sitePages')) pageSession(cleanRaw);
  state.raw = exportProject(normalizeProject(cleanRaw));
  if (typeof canvasUndo !== 'undefined') { canvasUndo.length = 0; canvasRedo.length = 0; refreshCanvasHistory(); }
  selectedCanvasKey = ''; selectedCanvasMeta = null; $('#canvas-inspector').hidden = true;
  if (hasAttachedAnalysis) state.analysis = attachedAnalysis && attachedAnalysis.data ? { projectId: state.raw.id, data: attachedAnalysis.data } : null;
  else if (state.analysis?.data) {
    // При открытии записи реестра raw.id может отличаться от нормализованного ID проекта.
    // Анализ уже выбранной записи привязываем к каноническому ID после нормализации.
    const sourceId = String(cleanRaw?.id || '');
    const selected = state.library.find(item => item?.raw && String(item.raw.id || '') === sourceId && item.analysis);
    if (selected) state.analysis = { projectId: state.raw.id, data: selected.analysis };
    else if (state.analysis.projectId === sourceId) {
      // Сохраняем анализ при нормализации экспортированного проекта:
      // исходный ID может отличаться от канонического ID после normalizeProject().
      state.analysis = { projectId: state.raw.id, data: state.analysis.data };
    } else if (state.analysis.projectId !== state.raw.id) state.analysis = null;
  }
  buildForm(); run();
  if (message) toast(message);
}
function download(name, text, type) {
  const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(new Blob([text], { type })), download: name });
  document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

$('#form').addEventListener('input', e => {
  const t = e.target;
  if (t.matches('[data-editor-search]')) {
    editorFieldQuery = t.value;
    applyEditorNavigation();
    return;
  }
  if (t.dataset.crop) {
    const role = t.dataset.crop, index = Number(t.dataset.cropIndex), viewport = t.dataset.cropViewport, axis = t.dataset.cropAxis;
    writeCrop(role, index, viewport, axis, t.value);
    const output = t.parentElement.querySelector('output');
    if (output) output.value = t.value + '%';
    const editor = t.closest('.crop-editor');
    const preview = editor?.querySelector('[data-crop-preview-role="' + role + '"][data-crop-preview-index="' + index + '"][data-crop-preview-viewport="' + viewport + '"]');
    if (preview) {
      const current = preview.style.objectPosition.split(/\\s+/);
      const x = axis === 'x' ? t.value : (current[0] || '50%').replace('%','');
      const y = axis === 'y' ? t.value : (current[1] || '50%').replace('%','');
      preview.style.objectPosition = x + '% ' + y + '%';
    }
  }
  else if (t.dataset.path) {
    set(t.dataset.path, t.value);
    if (t.dataset.path.startsWith('site.contacts.')) {
      const key = `contacts.${t.dataset.path.slice('site.contacts.'.length)}`;
      const states = { ...(state.raw.site?.fieldStates || {}) };
      if (t.value.trim()) states[key] = 'manual'; else if (states[key] === 'manual') delete states[key];
      state.raw.site = { ...(state.raw.site || {}), fieldStates: states };
    } else {
      const states = { ...(state.raw.fieldStates || {}) };
      if (t.value.trim()) states[t.dataset.path] = 'manual'; else if (states[t.dataset.path] === 'manual') delete states[t.dataset.path];
      state.raw.fieldStates = states;
    }
  }
  else if (t.dataset.list) set(t.dataset.list, textToRows(t.value, t.dataset.list));
  else if (t.dataset.special === 'stylePreset') {
    const preset = STYLE_PRESETS.find(item => item.id === t.value);
    if (preset) {
      state.raw.stylePresetId = preset.id;
      state.raw.architecture = preset.architecture; state.raw.architectureMode = 'exact'; delete state.raw.designArchitecture;
      state.raw.visualIdentityEnabled = true;
      state.raw.visualIdentityPaletteId = preset.palette;
      state.raw.visualIdentityShapeId = preset.shape;
      state.raw.cinematicLayers = preset.background;
    }
  } else if (t.dataset.special === 'navStyle') { if (t.value) state.raw.navStyle = t.value; else delete state.raw.navStyle; }
  else if (t.dataset.special === 'arch') {
    const [mode, id] = t.value.split(':');
    delete state.raw.designArchitecture;
    state.raw.architectureMode = mode; state.raw.architecture = mode === 'exact' ? id : 'auto';
    if (mode === 'family') state.raw.designArchitecture = id;
  } else if (t.dataset.special === 'palette') { state.raw.palette = { light: 'Светлая', dark: 'Тёмная', auto: '' }[t.value]; state.raw.paletteLocked = t.value !== 'auto'; }
  else if (t.dataset.special === 'fonts') state.raw.fonts = t.value;
  else if (t.dataset.special === 'transitionFrom' || t.dataset.special === 'transitionTo') {
    state.raw[t.dataset.special] = t.value;
    const st = $('#form').querySelector(`[data-transition-state="${t.dataset.special}"]`); if (st) st.textContent = t.value;
    const rb = $('#form').querySelector(`[data-transition-reset="${t.dataset.special}"]`); if (rb) rb.disabled = false;
  }
  else if (['transitionAngle', 'transitionHeight', 'transitionIntensity'].includes(t.dataset.special)) {
    state.raw[t.dataset.special] = Number(t.value);
    const out = $('#form').querySelector(`[data-transition-out="${t.dataset.special}"]`); if (out) out.value = t.value + (t.dataset.unit || '');
  }
  else if (t.dataset.special === 'effectMode') {
    state.raw.effectMode = t.value;
    if (t.value === 'auto') { delete state.raw.cardEffect; delete state.raw.heroEffect; delete state.raw.effectsAvoid; }
    if (t.value === 'manual') {
      if (!state.raw.cardEffect) state.raw.cardEffect = 'layered-shadow';
      if (!state.raw.heroEffect) state.raw.heroEffect = 'none';
    }
  }
  else if (['surfaceDepth', 'revealEffect', 'revealSpeed', 'textRevealSpeed', 'buttonStyle', 'cardEffect', 'heroEffect', 'motionStyle', 'artDirectionPreset', 'typeStyle', 'sectionLayout', 'textAnimation', 'buttonAnimation'].includes(t.dataset.special)) { const key = t.dataset.special; if (t.value) state.raw[key] = t.value; else delete state.raw[key]; if ((key === 'cardEffect' || key === 'heroEffect') && t.value) state.raw.effectMode = 'mixed'; const output = $('#form').querySelector(`#f-${key}-out`); if (output) output.value = t.value + '%'; }
  else if (t.dataset.special === 'cinematicLayers') { if (t.value) state.raw.cinematicLayers = t.value; else delete state.raw.cinematicLayers; }
  else if (t.dataset.special === 'graphicDirection') { if (t.value) state.raw.graphicDirection = t.value; else delete state.raw.graphicDirection; }
  else if (t.dataset.special === 'textEffect' || t.dataset.special === 'fontPair') { const key = t.dataset.special; if (t.value) state.raw[key] = t.value; else delete state.raw[key]; if (key === 'fontPair' && t.value) state.raw.fonts = 'web'; }
  else if (t.dataset.special === 'imageMask') { if (t.value) state.raw.imageMask = t.value; else delete state.raw.imageMask; }
  else if (t.dataset.special === 'mechanic') { if (t.value) state.raw.itemsMechanic = t.value; else delete state.raw.itemsMechanic; }
  else if (t.dataset.special === 'visualIdentityEnabled') state.raw.visualIdentityEnabled = t.checked;
  else if (t.dataset.special === 'quizEnabled') {
    state.raw.quiz = { ...(state.raw.quiz || {}), enabled: t.checked };
  }
  else if (t.dataset.special === 'visualIdentityPalette') { if (t.value) state.raw.visualIdentityPaletteId = t.value; else delete state.raw.visualIdentityPaletteId; }
  else if (t.dataset.special === 'visualIdentityShape') { if (t.value) state.raw.visualIdentityShapeId = t.value; else delete state.raw.visualIdentityShapeId; }
  else if (t.dataset.special === 'promptMode') state.raw.customPromptMode = t.value;
  else if (t.dataset.special === 'accent') { state.raw.accent = t.value; state.raw.accentLocked = true; }
  else if (t.dataset.special === 'accent-auto') {
    const color = t.closest('.row').querySelector('[type=color]');
    color.disabled = t.checked; state.raw.accentLocked = !t.checked; state.raw.accent = t.checked ? '' : color.value;
  }
  schedule();
});
function imageDataSize() {
  const values = [state.raw.images?.hero, state.raw.images?.heroMobile, ...Object.values(state.raw.imageArtDirection?.mobileSources?.gallery || {}), ...Object.values(state.raw.imageArtDirection?.mobileSources?.services || {}), ...(Array.isArray(state.raw.gallery) ? state.raw.gallery : []).map(g => g.src), ...(Array.isArray(state.raw.services) ? state.raw.services : []).map(s => Array.isArray(s) ? s[3] : s.image), ...(Array.isArray(state.raw.cases) ? state.raw.cases : []).map(s => Array.isArray(s) ? s[3] : s.image), ...Object.values(state.raw.canvasElements || {}).flatMap(items => (Array.isArray(items) ? items : []).map(item => item?.src))];
  return values.filter(v => typeof v === 'string' && v.startsWith('data:image/')).reduce((n, v) => n + v.length, 0);
}
function blobToDataUrl(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Не удалось прочитать обработанное изображение.'));
    reader.onload = () => resolve(String(reader.result || ''));
    reader.readAsDataURL(blob);
  });
}
function canvasBlob(canvas, type, quality) {
  return new Promise(resolve => canvas.toBlob(resolve, type, quality));
}
async function optimizeImage(file, maxEdge = MAX_IMAGE_EDGE) {
  if (!IMAGE_TYPES.has(file.type)) throw new Error('Формат не поддерживается. Выберите JPG, PNG, WebP, GIF или AVIF.');
  if (file.size > MAX_SOURCE_IMAGE_BYTES) throw new Error('Исходный файл больше 8 МБ. Выберите изображение меньшего размера.');
  const preserveOriginal = file.type === 'image/gif' || file.type === 'image/avif';
  if (preserveOriginal) {
    if (file.size > MAX_IMAGE_BYTES) throw new Error('GIF и AVIF сохраняются без преобразования, чтобы не потерять анимацию или особенности формата. Для этого файла нужен размер до 1 МБ.');
    return { data: await blobToDataUrl(file), originalBytes: file.size, finalBytes: file.size, optimized: false };
  }
  if (typeof createImageBitmap !== 'function') {
    if (file.size <= MAX_IMAGE_BYTES) return { data: await blobToDataUrl(file), originalBytes: file.size, finalBytes: file.size, optimized: false };
    throw new Error('Этот браузер не поддерживает оптимизацию изображений. Попробуйте современный Chrome, Edge или Firefox.');
  }
  let bitmap;
  try { bitmap = await createImageBitmap(file); }
  catch { 
    if (file.size <= MAX_IMAGE_BYTES) return { data: await blobToDataUrl(file), originalBytes: file.size, finalBytes: file.size, optimized: false };
    throw new Error('Не удалось открыть изображение для оптимизации. Проверьте файл или сохраните его как JPG/PNG.');
  }
  try {
    const scale = Math.min(1, maxEdge / Math.max(bitmap.width, bitmap.height));
    const initialWidth = Math.max(1, Math.round(bitmap.width * scale));
    const initialHeight = Math.max(1, Math.round(bitmap.height * scale));
    const edges = [...new Set([Math.max(initialWidth, initialHeight), 1400, 1100, 900, 720, 540, 360, 240].filter(n => n <= Math.max(initialWidth, initialHeight) && n > 0))];
    for (const edge of edges) {
      const factor = Math.min(1, edge / Math.max(initialWidth, initialHeight));
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(initialWidth * factor));
      canvas.height = Math.max(1, Math.round(initialHeight * factor));
      const context = canvas.getContext('2d');
      if (!context) throw new Error('Не удалось создать холст для оптимизации фотографии.');
      context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
      for (const quality of [0.82, 0.72, 0.62, 0.52]) {
        const blob = await canvasBlob(canvas, 'image/webp', quality);
        if (!blob || blob.type !== 'image/webp') break;
        if (blob.size <= MAX_IMAGE_BYTES) {
          const data = await blobToDataUrl(blob);
          return { data, originalBytes: file.size, finalBytes: blob.size, optimized: true, width: canvas.width, height: canvas.height };
        }
      }
    }
    throw new Error('После оптимизации фото всё ещё больше 1 МБ. Выберите другой снимок или уменьшите исходное разрешение.');
  } finally { bitmap.close?.(); }
}
async function optimizeGeneratedImage(dataUri, maxEdge = MAX_IMAGE_EDGE) {
  const response = await fetch(dataUri);
  if (!response.ok) throw new Error('Не удалось прочитать изображение от AI.');
  const blob = await response.blob();
  const file = new File([blob], 'ai-generated.jpg', { type: blob.type || 'image/jpeg' });
  return optimizeImage(file, maxEdge);
}
// ALT для созданного фото: что видит посетитель, а не служебный текст задания для фотографа.
function generatedAlt(slot, project) {
  const place = [project.brand, project.niche].filter(Boolean).join(' — ') || 'Наш проект';
  if (slot.role === 'service') return slot.label + ' — ' + (project.niche || project.brand || 'позиция каталога');
  if (slot.role === 'case') return `AI-концепт · иллюстрация для «${slot.label}»; не фото выполненной работы`;
  if (slot.role === 'gallery') return place + ': ' + slot.label.toLowerCase();
  return place;
}
let imageRequestActive = false;
async function requestProjectImages(...args) {
  if (imageRequestActive) throw new Error('Дождитесь окончания генерации фотографий.');
  imageRequestActive = true;
  try { return await generateProjectImages(...args); }
  finally { imageRequestActive = false; }
}

function openImagePrompt(slotId) {
  if (imageRequestActive || $('#auto-go')?.disabled) return toast('Дождитесь завершения генерации проекта.');
  const slot = imageSlots(result.project, result.concept).slots.find(item => item.id === slotId);
  if (!slot) return toast('Список изображений изменился. Откройте задание заново.');
  // Normalization drops blank rows and invalid gallery URLs. Do not write to a shifted index.
  const key = { service: 'services', case: 'cases', gallery: 'gallery' }[slot.role];
  if (key && (state.raw[key]?.length || 0) !== result.project[key].length) {
    return toast('Проверьте пустые строки и ссылки в списке. Не удалось однозначно определить место для фото.');
  }
  if (key && key !== 'gallery' && typeof state.raw[key]?.[slot.sourceIndex] !== 'object') {
    return toast('Сначала сохраните позицию в редакторе.');
  }
  const projectId = state.raw.id;
  const snapshot = JSON.stringify(state.raw);
  const dialog = document.createElement('dialog');
  dialog.id = 'image-prompt-dialog';
  dialog.setAttribute('aria-labelledby', 'image-prompt-heading');
  dialog.style.cssText = 'width:min(560px,94vw);max-height:90dvh;overflow:auto;padding:20px;background:var(--panel);color:var(--ink);border:1px solid var(--line);border-radius:16px';
  dialog.innerHTML = `<form>
    <h2 id="image-prompt-heading">${esc(slot.label)} · ${esc(slot.aspect)}</h2>
    <label for="slot-prompt">Промпт для изображения</label>
    <textarea id="slot-prompt" rows="8" maxlength="2000" required autofocus style="width:100%"></textarea>
    <p class="note">Один запрос к AI-серверу расходует ресурсы. ${slot.filled ? 'Новое фото заменит текущее. ' : ''}Проверьте соответствие оригиналу и описание ALT перед публикацией.</p>
    <p role="status"></p>
    <div class="spec-actions"><button type="submit">${slot.filled ? 'Заменить фото' : 'Создать фото'}</button>
    <button type="button">Отмена</button></div>
  </form>`;
  const field = dialog.querySelector('textarea');
  field.value = photoPrompt(slot, result.project, result.concept.visualSystem.graphicDirection);
  const submit = dialog.querySelector('[type=submit]');
  const status = dialog.querySelector('[role=status]');
  let controller;
  const cancel = () => { controller?.abort(); dialog.close(); };
  dialog.querySelector('[type=button]').onclick = cancel;
  dialog.oncancel = cancel;
  dialog.onclose = () => dialog.remove();
  dialog.onsubmit = async event => {
    event.preventDefault();
    if (submit.disabled) return;
    const prompt = field.value.trim();
    if (!prompt || prompt.length > 2000) { status.textContent = 'Введите от 1 до 2000 символов.'; return; }
    const endpoint = ($('#auto-endpoint')?.value || getDefaultAiEndpoint()).trim();
    if (!endpoint) { status.textContent = 'Укажите адрес AI-сервера в настройках генерации.'; return; }
    submit.disabled = field.disabled = true;
    status.textContent = 'Создаём изображение…';
    controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 120_000);
    try {
      await requestProjectImages(endpoint, projectId, undefined, { slotId, prompt, snapshot, signal: controller.signal });
      dialog.close();
      toast('Фото готово. Проверьте изображение в предпросмотре.');
    } catch (error) {
      status.textContent = controller.signal.aborted ? 'Время ожидания истекло.' : error.message;
      submit.disabled = field.disabled = false;
    } finally { clearTimeout(timeout); }
  };
  document.body.append(dialog);
  dialog.showModal();
}

async function generateProjectImages(endpoint, expectedProjectId, onProgress = () => {}, single = null) {
  const sourceDraft = state.raw;
  const assertCurrentProject = () => {
    if (single?.signal.aborted) throw new Error('Запрос отменён.');
    if (single && JSON.stringify(state.raw) !== single.snapshot) throw new Error('Проект изменился. Фото не заменено. Откройте задание заново.');
    if (state.raw.id !== expectedProjectId || sourceDraft !== state.raw) throw new Error('Проект изменён во время генерации. Фото не добавлены в другой проект.');
  };
  assertCurrentProject();
  const generationProject = result.project;
  const generationConcept = result.concept;
  const parsedEndpoint = new URL(endpoint, location.href);
  if (!/\/api\/generate-landing\/?$/i.test(parsedEndpoint.pathname)) throw new Error('В адресе AI-сервера должен быть путь /api/generate-landing.');
  parsedEndpoint.pathname = parsedEndpoint.pathname.replace(/\/api\/generate-landing\/?$/i, '/api/generate-image');
  const imageEndpoint = parsedEndpoint.toString();
  const slots = imageSlots(generationProject, generationConcept).slots;
  const rowSnapshot = new Map(['services', 'cases', 'gallery'].map(key => [key, JSON.stringify(state.raw[key] || [])]));
  const changedCollections = new Set();
  const hero = slots.find(slot => slot.id === 'hero');
  // Фото для всех карточек услуг (до 6): раньше только первые 2, и сетка карточек выглядела наполовину пустой.
  const products = slots.filter(slot => slot.role === 'service' && !slot.filled).slice(0, MAX_SERVICE_PHOTOS);
  // Все кадры галереи (8), максимум 3 case concepts, главное фото и до 6 карточек услуг — до 18 изображений.
  const gallery = slots.filter(slot => slot.role === 'gallery' && !slot.filled).slice(0, GALLERY_FRAMES);
  const cases = slots.filter(slot => slot.role === 'case' && !slot.filled).slice(0, CASE_IMAGE_LIMIT);
  const targets = single ? slots.filter(slot => slot.id === single.slotId) : [...(hero && !hero.filled ? [hero] : []), ...products, ...gallery, ...cases];
  if (single && targets.length !== 1) throw new Error('Не удалось определить место для фото.');
  if (!targets.length) return { generated: 0, skipped: true };
  // Английские описания ниши и позиций для генератора фото. Без них незнакомые нише слова уходили
  // транслитом («kofeynya»), и FLUX рисовал кадры, не относящиеся к бизнесу. Ошибка не прерывает генерацию.
  let visualHints = null;
  if (!single) try {
    const hintsEndpoint = new URL(imageEndpoint); hintsEndpoint.pathname = hintsEndpoint.pathname.replace(/\/api\/generate-image\/?$/i, '/api/visual-hints');
    const photoAnalysis = currentAnalysis() || {};
    const photoPrompts = Array.isArray(photoAnalysis.imagePrompts) ? photoAnalysis.imagePrompts.slice(0, 5) : [];
    const caseDetails = targets.filter(slot => slot.role === 'case').map(slot => `${slot.label}: ${slot.subject}`);
    const photoDetails = [generationProject.mainOffer || generationProject.description, ...photoPrompts, ...caseDetails]
      .filter(Boolean).join('\n').slice(0, 600);
    const hintsResponse = await fetch(hintsEndpoint.toString(), { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({
      niche: generationProject.niche || '', details: photoDetails,
      artDirection: [generationProject.visualDirection, generationProject.brandCharacter, generationProject.targetAudience]
        .map(value=>typeof value==='string'?value.trim().slice(0,140):'').filter(Boolean).join(' | ').slice(0,450),
      items: targets.filter(slot => slot.role === 'service' || slot.role === 'case').map(slot => slot.label),
    }) });
    const hintsPayload = await hintsResponse.json().catch(() => ({}));
    if (hintsResponse.ok && hintsPayload.hints) visualHints = hintsPayload.hints;
  } catch { /* остаются словарь ниш и транслит */ }
  assertCurrentProject();
  const photoProject = visualHints ? { ...generationProject, visualHints } : generationProject;
  let generated = 0, failed = 0, lastImageError = '', done = 0;
  // FLUX.2 klein реалистичнее, но тратит 10–15 с на кадр: 15 кадров подряд шли бы ~3 минуты.
  // Кадры запрашиваются по IMAGE_CONCURRENCY одновременно и сжимаются сразу; в проект записываются по порядку.
  const fetchSlotImage = async slot => {
    // Генератор (FLUX) понимает только английский: сюжет, обстановка и блюда переводятся по профилю ниши.
    const prompt = single?.prompt || photoPrompt(slot, photoProject, generationConcept.visualSystem.graphicDirection); // photoPrompt preserves managed instructions within the Worker 2,000-character limit.
    const imageStarted = Date.now();
    let response, payload;
    // Вторая попытка: Workers AI иногда отвечает временной ошибкой за секунду (живой прогон 20.11.2026).
    for (let attempt = 0; attempt < 2; attempt++) {
      assertCurrentProject();
      try {
        response = await fetch(imageEndpoint, { signal: single?.signal, method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ prompt, aspect: slot.aspect }) });
        payload = await response.json().catch(() => ({}));
      } catch (error) { response = null; payload = { error: 'сеть: ' + error.message }; }
      assertCurrentProject();
      if (single || (response?.ok && payload.image)) break;
      if (response && response.status < 500 && response.status !== 429) break;
      if (attempt === 0) {
        // 429 — лимит Workers AI: ждём минуту, а не повторяем запрос через 1,5 с.
        const retryAfter = Number(response?.headers?.get('Retry-After'));
        const delay = response?.status === 429 ? (Number.isFinite(retryAfter) && retryAfter > 0 ? retryAfter * 1000 : 60_000) : 1_500;
        await new Promise(resolve => setTimeout(resolve, delay));
      }
    }
    const ok = Boolean(response?.ok && payload.image);
    logAi({ kind: 'image', label: 'Фото: ' + slot.label, status: ok ? 'ok' : 'error', error: ok ? '' : payload.error || (response ? 'HTTP ' + response.status : ''), ms: Date.now() - imageStarted, model: payload.model || '', tokens: payload.usage?.totalTokens ?? null, route: payload.route || (String(payload.model || '').startsWith('@cf/') ? 'direct' : ''), provider: payload.provider || (String(payload.model || '').startsWith('@cf/') ? 'cloudflare' : '') });
    onProgress(++done, targets.length, slot.label);
    if (!ok) return { error: payload.error || 'AI не вернул изображение' + (response ? ' (HTTP ' + response.status + ').' : '.') };
    // Кадры галереи показываются шириной 240–600 px: 1100 px хватает и экономит место для 8 кадров.
    const optimized = await optimizeGeneratedImage('data:' + (payload.mimeType || 'image/jpeg') + ';base64,' + payload.image, slot.role === 'gallery' ? 1100 : MAX_IMAGE_EDGE);
    return { data: optimized.data };
  };
  const fetched = new Array(targets.length);
  let nextSlot = 0;
  const worker = async () => {
    while (nextSlot < targets.length && state.raw.id === expectedProjectId && sourceDraft === state.raw) {
      const index = nextSlot++;
      try { fetched[index] = await fetchSlotImage(targets[index]); }
      catch (error) { fetched[index] = { error: error.message || 'Ошибка обработки изображения' }; }
    }
  };
  await Promise.all(Array.from({ length: Math.min(IMAGE_CONCURRENCY, targets.length) }, worker));
  assertCurrentProject();
  const usedSources = new Set(collectImageAssets().map(asset => asset.src).filter(Boolean));
  for (const [key, snapshot] of rowSnapshot) if (JSON.stringify(state.raw[key] || []) !== snapshot) changedCollections.add(key);
  for (let index = 0; index < targets.length; index++) {
    const slot = targets[index];
    const alt = (single && slot.alt) || generatedAlt(slot, generationProject);
    const outcome = fetched[index];
    // Один неудачный кадр не обрывает остальные: его можно перегенерировать или загрузить своё фото.
    if (!outcome?.data) { failed++; lastImageError = outcome?.error || lastImageError; continue; }
    if (state.raw.id !== expectedProjectId || sourceDraft !== state.raw) throw new Error('Проект изменён во время генерации. Фото не добавлены в другой проект.');
    const data = outcome.data;
    const collection = { service: 'services', case: 'cases', gallery: 'gallery' }[slot.role];
    if (changedCollections.has(collection)) { failed++; lastImageError = 'Список изменился во время генерации; кадр пропущен.'; continue; }
    let previous = state.raw.images?.hero;
    if (slot.role === 'gallery') {
      const existing = state.raw.gallery?.[Number(slot.id.split('-')[1])];
      previous = typeof existing === 'string' ? existing : existing?.src;
    } else if (collection) {
      const row = state.raw[collection]?.[slot.sourceIndex];
      if (!row) { failed++; lastImageError = 'Позиция не найдена в проекте.'; continue; }
      previous = Array.isArray(row) ? row[3] : row.image;
    }
    if (!single && previous) continue;
    const replacedSize = typeof previous === 'string' && previous.startsWith('data:image/') ? previous.length : 0;
    if (usedSources.has(data)) { failed++; lastImageError = 'AI вернул повторяющееся изображение; кадр пропущен.'; continue; }
    if (imageDataSize() - replacedSize + data.length > MAX_IMAGE_DATA) { if (generated) { lastImageError = 'Достигнут лимит хранилища изображений проекта (3,8 МБ).'; failed += targets.length - index; break; } throw new Error('Достигнут лимит хранилища изображений проекта (3,8 МБ). Остальные фото не добавлены.'); }
    if (slot.id === 'hero') {
      state.raw.images = { ...(state.raw.images || {}), hero: data, heroAlt: alt };
    } else if (slot.role === 'service') {
      const services = Array.isArray(state.raw.services) ? [...state.raw.services] : [];
      const sourceIndex = Number.isInteger(slot.sourceIndex) ? slot.sourceIndex : Number(slot.id.split('-')[1]);
      const current = services[sourceIndex];
      if (Array.isArray(current)) {
        const row = [...current]; row[3] = data; row[4] = alt; services[sourceIndex] = row;
      } else if (current && typeof current === 'object') {
        services[sourceIndex] = { ...current, image: data, alt };
      }
      state.raw.services = services;
    } else if (slot.role === 'case') {
      const cases = Array.isArray(state.raw.cases) ? [...state.raw.cases] : [];
      const current = cases[slot.sourceIndex];
      if (Array.isArray(current)) {
        const row = [...current]; row[3] = data; row[4] = alt; cases[slot.sourceIndex] = row;
      } else if (current && typeof current === 'object') {
        cases[slot.sourceIndex] = { ...current, image: data, alt };
      }
      state.raw.cases = cases;
    } else if (slot.role === 'gallery') {
      const items = Array.isArray(state.raw.gallery) ? [...state.raw.gallery] : [];
      const galleryIndex = Math.min(Number(slot.id.split('-')[1]), items.length);
      const existing = { ...(typeof items[galleryIndex] === 'object' ? items[galleryIndex] : {}) };
      delete existing.width;
      delete existing.height;
      items[galleryIndex] = { ...existing, src: data, alt, caption: String(existing.caption || '').trim() || slot.label };
      state.raw.gallery = items;
    }
    usedSources.add(data);
    generated++;
  }
  if (!single) $('#auto-status').textContent = 'AI создал изображений: ' + generated + ' из ' + targets.length + '…';
  if (!generated && failed) throw new Error(lastImageError || 'AI не вернул изображения.');
  buildForm();
  run();
  return { generated, failed, skipped: false };
}
async function handleImageUpload(input) {
  const kind = input.dataset.upload, files = [...(input.files || [])];
  input.value = '';
  if (!files.length) return;
  const imageIndex = Number(input.dataset.imageIndex);
  const services = Array.isArray(state.raw.services) ? state.raw.services : [];
  if (kind === 'service' && !services.length) return toast('Сначала добавьте позиции в разделе «Каталог / услуги / меню».');
  if (['gallery-mobile', 'service-mobile'].includes(kind) && (!Number.isInteger(imageIndex) || imageIndex < 0)) return toast('Не удалось определить фотографию для мобильной версии.');
  const target = kind === 'service' ? Number($('#f--serviceUpload-target')?.value) : -1;
  if (kind === 'service' && (!Number.isInteger(target) || target < 0 || target >= services.length)) return toast('Выберите позицию товара или услуги.');
  if (kind === 'service-mobile' && imageIndex >= services.length) return toast('Позиция товара или услуги больше не существует.');
  if (kind === 'gallery-mobile' && imageIndex >= (state.raw.gallery || []).length) return toast('Фотография галереи больше не существует.');
  let added = 0;
  for (const file of files) {
    try {
      const optimized = await optimizeImage(file);
      const data = optimized.data;
      const mobileSources = state.raw.imageArtDirection?.mobileSources || {};
      const current = kind === 'hero' ? state.raw.images?.hero
        : kind === 'hero-mobile' ? state.raw.images?.heroMobile
        : kind === 'gallery-mobile' ? mobileSources.gallery?.[imageIndex]
        : kind === 'service-mobile' ? mobileSources.services?.[imageIndex]
        : kind === 'service' ? (Array.isArray(services[target]) ? services[target][3] : services[target].image)
        : '';
      const replacingSize = typeof current === 'string' && current.startsWith('data:image/') ? current.length : 0;
      if (imageDataSize() - replacingSize + data.length > MAX_IMAGE_DATA) throw new Error('Общий объём загруженных фото превышает лимит 3,8 МБ. Удалите лишние снимки или уменьшите их размер.');
      const imageName = file.name.replace(/\.[^.]+$/, '');
      if (kind === 'hero') {
        state.raw.images = { ...(state.raw.images || {}), hero: data, heroAlt: state.raw.images?.heroAlt || '' };
      } else if (kind === 'hero-mobile') {
        state.raw.images = { ...(state.raw.images || {}), heroMobile: data };
      } else if (kind === 'gallery') {
        state.raw.gallery = [...(state.raw.gallery || []), { src: data, caption: imageName, alt: '' }];
      } else if (kind === 'gallery-mobile' || kind === 'service-mobile') {
        const root = state.raw.imageArtDirection || (state.raw.imageArtDirection = {});
        root.mobileSources = root.mobileSources || {};
        const key = kind === 'gallery-mobile' ? 'gallery' : 'services';
        root.mobileSources[key] = root.mobileSources[key] || {};
        root.mobileSources[key][imageIndex] = data;
      } else if (kind === 'service') {
        const row = services[target];
        const cells = Array.isArray(row) ? [...row] : [row.title || '', row.text || row.description || '', row.price || '', row.image || '', row.alt || ''];
        cells[3] = data;
        cells[4] = cells[4] || cells[0];
        state.raw.services[target] = cells;
      }
      added++;
      if (optimized.optimized) toast('Фото оптимизировано: ' + (optimized.width + '×' + optimized.height) + ', ' + Math.round(optimized.finalBytes / 1024) + ' КБ вместо ' + Math.round(optimized.originalBytes / 1024) + ' КБ');
    } catch (err) { toast(err.message); }
  }
  if (added) { buildForm(); run(); toast(added === 1 ? 'Фотография добавлена в проект' : 'Добавлено фотографий: ' + added); }
}
$('#form').addEventListener('change', e => {
  const input = e.target;
  if (input.matches('[data-editor-category]')) {
    editorSectionFilter = input.value;
    applyEditorNavigation(true);
    return;
  }
  if (input.matches('[data-hide-cta]')) {
    const states = { ...(state.raw.fieldStates || {}) };
    if (input.checked) states.cta = 'hidden'; else delete states.cta;
    state.raw.fieldStates = states;
    run(); buildForm(); toast(input.checked ? 'Главная кнопка скрыта вручную' : 'Главная кнопка снова подбирается автоматически');
    return;
  }
  let photoTextChanged = false;
  if (input.matches('[data-hero-alt]')) { state.raw.images = { ...(state.raw.images || {}), heroAlt: input.value }; photoTextChanged = true; }
  if (input.matches('[data-gallery-caption]')) { const g = state.raw.gallery[Number(input.dataset.galleryCaption)]; if (g) { g.caption = input.value.slice(0, 180); photoTextChanged = true; } }
  if (input.matches('[data-gallery-alt]')) { const g = state.raw.gallery[Number(input.dataset.galleryAlt)]; if (g) { g.alt = input.value; photoTextChanged = true; } }
  if (input.matches('[data-service-alt]')) { const row = state.raw.services[Number(input.dataset.serviceAlt)]; if (row) { if (Array.isArray(row)) row[4] = input.value; else row.alt = input.value; photoTextChanged = true; } }
  if (photoTextChanged) run();
  const upload = input.closest('[data-upload]'); if (upload) handleImageUpload(upload);
});
function swapIndexedEntries(bucket, from, to) {
  if (!bucket || typeof bucket !== 'object') return;
  if (Array.isArray(bucket)) {
    [bucket[from], bucket[to]] = [bucket[to], bucket[from]];
    return;
  }
  const a = Object.prototype.hasOwnProperty.call(bucket, from) ? bucket[from] : undefined;
  const b = Object.prototype.hasOwnProperty.call(bucket, to) ? bucket[to] : undefined;
  if (b === undefined) delete bucket[from]; else bucket[from] = b;
  if (a === undefined) delete bucket[to]; else bucket[to] = a;
}
function removeIndexedEntry(bucket, index) {
  if (!bucket || typeof bucket !== 'object' || !Number.isInteger(index) || index < 0) return;
  if (Array.isArray(bucket)) { bucket.splice(index, 1); return; }
  const entries = Object.entries(bucket).filter(([key]) => /^(0|[1-9]\d*)$/.test(key));
  for (const [key] of entries) if (Number(key) >= index) delete bucket[key];
  for (const [key, value] of entries) if (Number(key) > index) bucket[Number(key) - 1] = value;
}
function reorderIndexedEntries(bucket, from, to) {
  if (!bucket || typeof bucket !== 'object' || from === to) return;
  if (Array.isArray(bucket)) {
    // Sparse metadata must follow the full gallery indices, not the current array length.
    if (bucket.length <= Math.max(from, to)) bucket.length = Math.max(from, to) + 1;
    const value = bucket.splice(from, 1)[0];
    bucket.splice(to, 0, value);
    return;
  }
  const numeric = Object.entries(bucket).filter(([key]) => Number.isInteger(Number(key)) && String(Number(key)) === key);
  const values = new Map(numeric.map(([key, value]) => [Number(key), value]));
  const next = new Map();
  for (const [key, value] of Object.entries(bucket)) if (!(Number.isInteger(Number(key)) && String(Number(key)) === key)) next.set(key, value);
  for (const [index, value] of values) {
    let target = index;
    if (index === from) target = to;
    else if (from < to && index > from && index <= to) target = index - 1;
    else if (from > to && index >= to && index < from) target = index + 1;
    next.set(String(target), value);
  }
  for (const key of Object.keys(bucket)) delete bucket[key];
  for (const [key, value] of next) bucket[key] = value;
}
function reorderGalleryImage(from, to) {
  const gallery = state.raw.gallery;
  if (!Array.isArray(gallery) || from === to || from < 0 || to < 0 || from >= gallery.length || to >= gallery.length) return;
  gallery.splice(to, 0, gallery.splice(from, 1)[0]);
  const art = state.raw.imageArtDirection || {};
  reorderIndexedEntries(art.gallery, from, to);
  reorderIndexedEntries(art.mobileSources?.gallery, from, to);
  buildForm(); run(); toast('Порядок фотографий обновлён');
}
function moveGalleryImage(from, direction) {
  const gallery = state.raw.gallery;
  const to = from + direction;
  if (!Array.isArray(gallery) || from < 0 || to < 0 || from >= gallery.length || to >= gallery.length) return;
  [gallery[from], gallery[to]] = [gallery[to], gallery[from]];
  const art = state.raw.imageArtDirection || {};
  swapIndexedEntries(art.gallery, from, to);
  const mobile = art.mobileSources?.gallery;
  swapIndexedEntries(mobile, from, to);
  buildForm(); run(); toast('Порядок фотографий обновлён');
}
// ---------- Расположение блоков: перетаскивание и кнопки ↑↓ ----------
const ORDER_SECTION_LABELS = { about: 'О нас', items: 'Каталог', advantages: 'Преимущества', process: 'Этапы работы', gallery: 'Галерея', pricing: 'Тарифы и пакеты', cases: 'Кейсы и результаты', comparisons: 'Сравнение вариантов', metrics: 'Данные и показатели', beforeAfter: 'До и после', calculator: 'Предварительный расчёт', quiz: 'Подбор по квизу', faq: 'Вопросы и ответы', testimonials: 'Отзывы', team: 'Команда', stats: 'Факты и цифры' };
const ORDER_SECTION_TITLES = { about: 'aboutTitle', items: 'servicesTitle', advantages: 'advantagesTitle', process: 'processTitle', pricing: 'pricingTitle', cases: 'casesTitle', comparisons: 'comparisonTitle', metrics: 'chartTitle', beforeAfter: 'beforeAfterTitle', calculator: 'calculatorTitle', quiz: 'quizTitle' };
const ORDER_LISTS = [['services', 'Позиции каталога'], ['pricing', 'Тарифы и пакеты'], ['cases', 'Кейсы и результаты'], ['comparisons', 'Сравнение вариантов'], ['metrics', 'Данные и показатели'], ['beforeAfter', 'Фото «До и после»'], ['advantages', 'Преимущества'], ['process', 'Этапы работы'], ['faqs', 'Вопросы и ответы'], ['testimonials', 'Отзывы'], ['team', 'Команда'], ['stats', 'Факты и цифры'], ['canvasBlocks', 'Добавленные блоки']];
const orderItemTitle = r => String(Array.isArray(r) ? r[0] ?? '' : r?.title ?? r ?? '').trim() || 'Без названия';
function currentSectionOrder() {
  return (result?.concept?.homepage?.sectionOrder || []).filter(id => id !== 'contact');
}
function orderedCanvasBlocks() {
  const anchors = ['hero', ...currentSectionOrder(), 'contact'];
  const rank = new Map(anchors.map((anchor, index) => [anchor, index]));
  return (Array.isArray(state.raw.canvasBlocks) ? state.raw.canvasBlocks : [])
    .map((block, index) => ({ block, index, rank: rank.get(block.after) ?? rank.get('contact') }))
    .sort((a, b) => a.rank - b.rank || a.index - b.index)
    .map(entry => entry.block);
}
function orderList(kind, label, titles) {
  if (titles.length < 2) return '';
  const last = titles.length - 1;
  const reset = kind === 'sections' && state.raw.sectionOrder ? '<button type="button" data-order-reset>Вернуть автоматический порядок</button>' : '';
  return `<div class="order-block"><p class="order-block__title">${esc(label)}${kind === 'sections' ? (state.raw.sectionOrder ? ' · вручную' : ' · авто') : ''}</p><ol class="order-list" data-order-list="${kind}">${titles.map((t, i) => `<li draggable="true" data-order-item="${i}"><span class="order-list__grip" aria-hidden="true">⋮⋮</span><span class="order-list__name">${esc(t)}</span><span class="order-list__btns"><button type="button" data-order-move="${i}" data-direction="-1" ${i === 0 ? 'disabled' : ''} aria-label="«${esc(t)}» выше" title="Выше">↑</button><button type="button" data-order-move="${i}" data-direction="1" ${i === last ? 'disabled' : ''} aria-label="«${esc(t)}» ниже" title="Ниже">↓</button></span></li>`).join('')}</ol>${reset}</div>`;
}
function sectionVisibilityControl() {
  const available = new Set(result?.concept?.homepage?.sectionOrder || []);
  const hidden = new Set([...(Array.isArray(state.raw.hiddenSections) ? state.raw.hiddenSections : []), ...Object.keys(state.raw.fieldStates || {}).filter(key => key.startsWith('sections.') && state.raw.fieldStates[key] === 'hidden').map(key => key.slice(9))]);
  const labels = { ...ORDER_SECTION_LABELS, contact: 'Контакты' };
  const choices = Object.entries(labels).filter(([id]) => available.has(id) || hidden.has(id));
  if (!choices.length) return '';
  return `<fieldset class="order-block section-visibility"><legend class="order-block__title">Показывать секции</legend><div class="section-visibility__list">${choices.map(([id, label]) => `<label><input type="checkbox" data-section-visibility="${id}"${hidden.has(id) ? '' : ' checked'}> ${esc(label)}</label>`).join('')}</div></fieldset>`;
}
function layoutControl() {
  const sections = currentSectionOrder().map(sid => {
    const custom = ORDER_SECTION_TITLES[sid] && String(state.raw[ORDER_SECTION_TITLES[sid]] || '').trim();
    return custom ? `${ORDER_SECTION_LABELS[sid] || sid}: ${custom}` : ORDER_SECTION_LABELS[sid] || sid;
  });
  const html = orderList('sections', 'Секции страницы (первый экран всегда сверху)', sections) + sectionVisibilityControl()
    + ORDER_LISTS.map(([key, label]) => {
      const rows = key === 'canvasBlocks' ? orderedCanvasBlocks() : (Array.isArray(state.raw[key]) ? state.raw[key] : []);
      return orderList(key, label, rows.map(orderItemTitle));
    }).join('');
  return html || '<span class="note">Пока нечего переставлять: добавьте секции и позиции.</span>';
}
/** Переставляет элемент from → to в секциях или в списке проекта и пересобирает страницу. */
function reorderLayout(kind, from, to) {
  if (from === to || to < 0) return;
  if (kind === 'sections') {
    const order = currentSectionOrder();
    if (from >= order.length || to >= order.length) return;
    rememberCanvasChange();
    order.splice(to, 0, order.splice(from, 1)[0]);
    state.raw.sectionOrder = order;
  } else if (kind === 'canvasBlocks') {
    const list = orderedCanvasBlocks();
    if (from >= list.length || to >= list.length) return;
    rememberCanvasChange();
    const [moved] = list.splice(from, 1);
    list.splice(to, 0, moved);
    const neighbor = list[to - 1] || list[to + 1];
    if (neighbor) moved.after = neighbor.after || 'contact';
    state.raw.canvasBlocks = list;
  } else {
    const list = state.raw[kind];
    if (!Array.isArray(list) || from >= list.length || to >= list.length) return;
    rememberCanvasChange();
    list.splice(to, 0, list.splice(from, 1)[0]);
    if (kind === 'services') {
      const art = state.raw.imageArtDirection || {};
      reorderIndexedEntries(art.services, from, to);
      reorderIndexedEntries(art.mobileSources?.services, from, to);
    }
  }
  run(); buildForm(); toast('Расположение сохранено');
  requestAnimationFrame(() => $(`[data-order-list="${kind}"] [data-order-item="${to}"] [data-order-move]:not([disabled])`)?.focus());
}
let orderDrag = null;
$('#form').addEventListener('dragstart', e => {
  const item = e.target.closest?.('[data-order-item]');
  if (!item) return;
  orderDrag = { kind: item.parentElement.dataset.orderList, from: Number(item.dataset.orderItem) };
  item.classList.add('is-dragging');
  if (e.dataTransfer) { e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', String(orderDrag.from)); }
});
$('#form').addEventListener('dragover', e => {
  const item = e.target.closest?.('[data-order-item]');
  if (!item || !orderDrag || item.parentElement.dataset.orderList !== orderDrag.kind) return;
  e.preventDefault();
  $('#form').querySelectorAll('[data-order-item].is-drop-target').forEach(n => n.classList.remove('is-drop-target'));
  if (Number(item.dataset.orderItem) !== orderDrag.from) item.classList.add('is-drop-target');
});
$('#form').addEventListener('drop', e => {
  const item = e.target.closest?.('[data-order-item]');
  if (!item || !orderDrag || item.parentElement.dataset.orderList !== orderDrag.kind) return;
  e.preventDefault();
  const { kind, from } = orderDrag; orderDrag = null;
  reorderLayout(kind, from, Number(item.dataset.orderItem));
});
$('#form').addEventListener('dragend', () => {
  orderDrag = null;
  $('#form').querySelectorAll('[data-order-item].is-dragging,[data-order-item].is-drop-target').forEach(n => n.classList.remove('is-dragging', 'is-drop-target'));
});
$('#form').addEventListener('change', e => {
  const input = e.target.closest('[data-section-visibility]');
  if (!input) return;
  const id = input.dataset.sectionVisibility;
  const states = { ...(state.raw.fieldStates || {}) };
  if (input.checked) { delete states[`sections.${id}`]; state.raw.hiddenSections = (Array.isArray(state.raw.hiddenSections) ? state.raw.hiddenSections : []).filter(value => value !== id); }
  else { states[`sections.${id}`] = 'hidden'; state.raw.hiddenSections = [...new Set([...(Array.isArray(state.raw.hiddenSections) ? state.raw.hiddenSections : []), id])]; }
  state.raw.fieldStates = states;
  rememberCanvasChange(); run(); buildForm();
  toast(input.checked ? 'Секция снова будет подбираться движком' : 'Секция скрыта вручную');
});
$('#form').addEventListener('click', e => {
  const move = e.target.closest('[data-order-move]');
  if (move) { const from = Number(move.dataset.orderMove); reorderLayout(move.closest('[data-order-list]').dataset.orderList, from, from + Number(move.dataset.direction)); return; }
  if (e.target.closest('[data-order-reset]')) { rememberCanvasChange(); delete state.raw.sectionOrder; run(); buildForm(); toast('Порядок секций снова подбирает движок'); }
});

// Перетаскивание прямо в предпросмотре: в страницу добавляется служебный скрипт (только в редакторе, не в экспорт).
let arrangeMode = false;
const ARRANGE_SCRIPT = `<script>(()=>{const css=document.createElement('style');css.textContent='.uds-arrange [data-arrange]{outline:2px dashed rgba(80,120,255,.55);outline-offset:-4px;cursor:grab;position:relative}.uds-arrange [data-arrange].is-over{outline:3px solid #3b6cff}.uds-arrange [data-arrange].is-drag{opacity:.45}.uds-arrange [data-arrange]>.uds-arrange-tag{position:absolute;top:8px;left:8px;z-index:50;padding:3px 8px;border-radius:6px;background:#3b6cff;color:#fff;font:600 12px/1.4 system-ui;display:flex;gap:6px;align-items:center}.uds-arrange-tag button{all:unset;cursor:pointer;min-width:24px;min-height:24px;text-align:center;border-radius:4px;background:rgba(255,255,255,.2)}.uds-arrange-tag button:focus-visible{outline:2px solid #fff}';document.head.append(css);document.documentElement.classList.add('uds-arrange');document.querySelectorAll('[data-reveal]').forEach(n=>n.classList.add('is-in'));
const order=()=>secs.map(s=>([...s.classList].find(c=>c.startsWith('sec--'))||'').slice(5));const send=(kind,from,to)=>parent.postMessage({type:'uds-arrange',kind,from,to,order:order()},'*');
const mark=(nodes,kind,label)=>nodes.forEach((n,i)=>{n.dataset.arrange=kind;n.dataset.arrangeIndex=i;n.draggable=true;if(label){const t=document.createElement('span');t.className='uds-arrange-tag';t.textContent=label(n,i);[['↑',-1],['↓',1]].forEach(([s,d])=>{if(i+d<0||i+d>=nodes.length)return;const b=document.createElement('button');b.type='button';b.textContent=s;b.setAttribute('aria-label',(d<0?'Выше: ':'Ниже: ')+label(n,i).slice(2));b.addEventListener('click',()=>send(kind,i,i+d));t.append(b);});n.prepend(t);}});
const secs=[...document.querySelectorAll('main section.ds-section')].filter(s=>!s.classList.contains('sec--contact')&&!s.classList.contains('sec--custom')&&[...s.classList].some(c=>c.startsWith('sec--')));
mark(secs,'section',s=>'⇅ '+([...s.classList].find(c=>c.startsWith('sec--'))||'').slice(5));
mark([...document.querySelectorAll('section[data-uds-block]')],'custom-block',s=>'⇅ '+(s.querySelector('h2')?.textContent||'Блок'));
mark([...document.querySelectorAll('li.item[id^="item-"]')],'item');
let drag=null;addEventListener('dragstart',e=>{if(e.target.closest('h1,h2,h3,h4,p,blockquote,a,button,li,img,figure,svg,span,strong,em,dialog,[role=dialog],section.ds-section,.hero,.ds-card,.item,.spotlight,.tool,.bento__cell,nav,.site-head,footer,.foot,address,form,.form,.uds-added-element')&&!e.target.closest('.uds-arrange-tag,li.item'))return;const n=e.target.closest&&e.target.closest('[data-arrange]');if(!n)return;e.stopPropagation();drag=n;n.classList.add('is-drag');e.dataTransfer.effectAllowed='move';e.dataTransfer.setData('text/plain','x');},true);
const dropTarget=e=>{if(drag?.dataset.arrange==='custom-block')return e.target.closest('main section:not(.sec--contact)');if(drag?.dataset.arrange==='item'){const section=e.target.closest('main section');if(section&&section!==drag.closest('section'))return section}return e.target.closest('[data-arrange="'+drag?.dataset.arrange+'"]')};
addEventListener('dragover',e=>{if(!drag)return;const n=dropTarget(e);document.querySelectorAll('.is-over').forEach(x=>x.classList.remove('is-over'));if(!n)return;e.preventDefault();if(n!==drag)n.classList.add('is-over');});
addEventListener('drop',e=>{if(!drag)return;const kind=drag.dataset.arrange;const n=dropTarget(e);if(!n)return;e.preventDefault();if(kind==='item'&&n.matches('main section')&&n!==drag.closest('section')){const rect=n.getBoundingClientRect();parent.postMessage({type:'uds-canvas-move',key:drag.dataset.udsEditKey,sectionId:n.classList.contains('hero')?'hero':n.id,x:Math.max(0,Math.min(100,(e.clientX-rect.left)/Math.max(1,rect.width)*100)),y:Math.max(0,Math.min(100,(e.clientY-rect.top)/Math.max(1,rect.height)*100))},'*');return}if(kind==='custom-block'){if(n===drag)return;const detail={type:'uds-arrange',kind:'custom-place',blockId:drag.dataset.udsBlock};if(n.dataset.udsBlock)detail.targetBlockId=n.dataset.udsBlock;else detail.after=n.classList.contains('hero')?'hero':n.id;parent.postMessage(detail,'*');return}const from=kind==='item'?Number(drag.dataset.udsItemIndex):Number(drag.dataset.arrangeIndex);const to=kind==='item'?Number(n.dataset.udsItemIndex):Number(n.dataset.arrangeIndex);send(kind,from,to);});
addEventListener('dragend',()=>{if(drag)drag.classList.remove('is-drag');drag=null;document.querySelectorAll('.is-over').forEach(x=>x.classList.remove('is-over'));});
addEventListener('click',e=>{if(e.target.closest('a,button'))e.preventDefault();},true);})();<\/script>`;
const CANVAS_SCRIPT = `<script>(()=>{const editCss=document.createElement('style');editCss.textContent='.uds-edit-selected{outline:2px solid #4d7cff!important;outline-offset:3px!important;border-radius:3px}.uds-arrange h1,.uds-arrange h2,.uds-arrange h3,.uds-arrange h4,.uds-arrange p,.uds-arrange blockquote,.uds-arrange a,.uds-arrange button{cursor:text}.uds-arrange h1:hover:not(.uds-edit-selected),.uds-arrange h2:hover:not(.uds-edit-selected),.uds-arrange h3:hover:not(.uds-edit-selected),.uds-arrange h4:hover:not(.uds-edit-selected),.uds-arrange p:hover:not(.uds-edit-selected),.uds-arrange blockquote:hover:not(.uds-edit-selected),.uds-arrange a:hover:not(.uds-edit-selected),.uds-arrange button:hover:not(.uds-edit-selected){outline:1px dashed #4d7cff88!important;outline-offset:3px}.uds-arrange h1,.uds-arrange h2,.uds-arrange h3,.uds-arrange h4,.uds-arrange p,.uds-arrange blockquote{user-select:none;-webkit-user-select:none}[contenteditable="true"]{outline:2px solid #4d7cff!important;outline-offset:3px;user-select:text!important;-webkit-user-select:text!important;cursor:text}';document.head.append(editCss);const send=(type,data={})=>parent.postMessage({type,...data},'*');/* scroll position is reported by the debounced preview listener */const pathKey=n=>{const a=[];while(n&&n!==document.body){const p=n.parentElement;if(!p)return'';a.unshift([...p.children].filter(x=>!x.classList.contains('uds-arrange-tag')).indexOf(n));n=p}return a.join('.')};const key=n=>n.dataset.udsEditKey||pathKey(n);const candidates=()=>[...document.querySelectorAll('h1,h2,h3,h4,p,blockquote,a,button,li,img,figure,figcaption,svg,span,strong,em,dialog,[role=dialog],section.ds-section,.hero,.ds-card,.item,.spotlight,.tool,.bento__cell,nav,.site-head,footer,.foot,address,form,.form,.uds-added-element')].filter(n=>(n.textContent.trim()||n.matches('img,figure,svg,dialog,[role=dialog],section.ds-section,.hero,.ds-card,.item,.spotlight,.tool,.bento__cell,nav,.site-head,footer,.foot,address,form,.form,.uds-added-element'))&&(!n.children.length||/^H[1-4]$/.test(n.tagName)||n.matches('img,figure,svg,dialog,[role=dialog],section.ds-section,.hero,.ds-card,.item,.spotlight,.tool,.bento__cell,nav,.site-head,footer,.foot,address,form,.form,.uds-added-element'))&&!n.closest('.uds-arrange-tag'));const assignKeys=()=>{const list=candidates(),counts=new Map(),used=new Set(),keep=new Set();for(const n of list){const key=n.dataset.udsEditKey,match=String(key||'').match(/^u:([\\w-]+):(\\d+)$/);if(match&&!used.has(key)){used.add(key);keep.add(n);counts.set(match[1],Math.max(counts.get(match[1])||0,Number(match[2])))}}for(const n of list){if(keep.has(n))continue;const itemScope=n.closest('[data-uds-edit-scope]')?.dataset.udsEditScope;const section=n.closest('[data-uds-block]')||n.closest('section');const namedSection=itemScope||section?.id||[...(section?.classList||[])].find(c=>c.startsWith('sec--'))?.slice(5)||(n.closest('.hero')?'hero':'main');const prefix=n.matches('img,figure,svg')?'media-':n.matches('span,strong,em')?'inline-':n.matches('dialog,[role=dialog]')?'dialog-':n.matches('section.ds-section,.hero,.ds-card,.item,.spotlight,.tool,.bento__cell,nav,.site-head,footer,.foot,address,form,.form,.uds-added-element')?'layout-':'';const scope=prefix+(n.id?'id-'+n.id:namedSection).replace(/[^\\w-]/g,'-').slice(0,48);let value=counts.get(scope)||0;do{value++}while(used.has('u:'+scope+':'+value));const key='u:'+scope+':'+value;n.dataset.udsEditKey=key;used.add(key);counts.set(scope,value)}};assignKeys();const label=n=>(n.tagName.toLowerCase()+': '+n.textContent.trim()).slice(0,90);const pick=n=>{if(!n)return;document.querySelectorAll('.uds-edit-selected').forEach(x=>x.classList.remove('uds-edit-selected'));n.classList.add('uds-edit-selected');const r=n.getBoundingClientRect();send('uds-canvas-select',{key:key(n),tag:n.tagName.toLowerCase(),button:n.matches('button,a.ds-button'),layout:n.matches('section.ds-section,.hero,.ds-card,.item,.spotlight,.tool,.bento__cell,nav,.site-head,footer,.foot,address,form,.form,.uds-added-element,dialog,[role=dialog]'),text:n.textContent.trim(),alt:n.matches('img')?n.alt:'',href:n.matches('a')?n.getAttribute('href')||'':'',label:label(n),color:getComputedStyle(n).color,background:getComputedStyle(n).backgroundColor,fontSize:parseFloat(getComputedStyle(n).fontSize)||24,opacity:parseFloat(getComputedStyle(n).opacity)||0,align:getComputedStyle(n).textAlign,blockId:n.closest('[data-uds-block]')?.dataset.udsBlock||'',sectionId:n.closest('section')?.id||(n.closest('.hero')?'hero':''),elementId:n.closest('[data-uds-element]')?.dataset.udsElement||'',rect:{center:r.left+r.width/2,viewport:innerWidth,width:n.offsetWidth,height:n.offsetHeight}})};const refresh=()=>send('uds-canvas-layers',{layers:candidates().map(n=>({key:key(n),label:label(n)}))});const editable=e=>{const n=e.target.closest('h1,h2,h3,h4,p,blockquote,a,button,li,img,figure,figcaption,svg,span,strong,em,dialog,[role=dialog],section.ds-section,.hero,.ds-card,.item,.spotlight,.tool,.bento__cell,nav,.site-head,footer,.foot,address,form,.form,.uds-added-element');return n&&(n.matches('img,figure,svg,dialog,[role=dialog],section.ds-section,.hero,.ds-card,.item,.spotlight,.tool,.bento__cell,nav,.site-head,footer,.foot,address,form,.form,.uds-added-element')||!n.children.length||/^H[1-4]$/.test(n.tagName))?n:null};document.addEventListener('dblclick',e=>{const n=editable(e);if(!n||n.matches('img,figure,svg,dialog,[role=dialog],section.ds-section,.hero,.ds-card,.item,.spotlight,.tool,.bento__cell,nav,.site-head,footer,.foot,address,form,.form,.uds-added-element'))return;e.preventDefault();e.stopPropagation();n.dataset.udsBeforeInline=n.textContent;n.contentEditable='true';n.focus()});document.addEventListener('keydown',e=>{const n=e.target.closest('[contenteditable="true"]');if(!n)return;if(e.key==='Enter'&&!e.shiftKey){e.preventDefault();n.blur()}if(e.key==='Escape'){e.preventDefault();n.textContent=n.dataset.udsBeforeInline||'';n.dataset.udsCancelInline='1';n.blur()}});document.addEventListener('blur',e=>{const n=e.target.closest?.('[contenteditable="true"]');if(!n)return;n.contentEditable='false';if(n.dataset.udsCancelInline){delete n.dataset.udsCancelInline;return}send('uds-canvas-inline-commit',{key:key(n),text:n.textContent.slice(0,2000)})},true);document.addEventListener('keydown',e=>{const editing=e.target.closest?.('[contenteditable="true"]'),key=e.key.toLowerCase(),modifier=e.ctrlKey||e.metaKey;if(!editing&&(key==='contextmenu'||(key==='f10'&&e.shiftKey))){e.preventDefault();const selected=document.querySelector('.uds-edit-selected');send(selected?'uds-canvas-options':'uds-canvas-menu',selected?{key:key(selected)}:{});return}if(editing){if(modifier&&key==='d')e.preventDefault();return}if((modifier&&['z','y','d'].includes(key))||key==='delete'||(['arrowleft','arrowright','arrowup','arrowdown'].includes(key)&&document.querySelector('.uds-edit-selected'))){e.preventDefault();send('uds-canvas-shortcut',{key,modifier,shift:e.shiftKey})}},true);document.addEventListener('click',e=>{if(document.documentElement.dataset.udsCanvasDragged){e.preventDefault();e.stopPropagation();return}if(e.target.closest('[contenteditable="true"]'))return;if(e.target.closest('.uds-arrange-tag'))return;e.preventDefault();e.stopPropagation();const n=editable(e);if(n)pick(n);else send('uds-canvas-menu',{key:''})},true);document.addEventListener('contextmenu',e=>{e.preventDefault();e.stopPropagation();const n=editable(e);if(n){pick(n);send('uds-canvas-options',{key:key(n)})}else send('uds-canvas-menu',{key:''})},true);let pressTimer=null;document.addEventListener('pointerdown',e=>{if(e.pointerType!=='touch')return;const n=editable(e);if(!n)return;pressTimer=setTimeout(()=>{pick(n);send('uds-canvas-options',{key:key(n)});pressTimer=null},560)},{passive:false});for(const ev of ['pointerup','pointercancel','pointermove'])document.addEventListener(ev,()=>{clearTimeout(pressTimer);pressTimer=null},{passive:true});addEventListener('message',e=>{if(e.source!==parent)return;const m=e.data||{};if(m.type==='uds-canvas-arrange-fan'){const section=m.sectionId==='hero'?document.querySelector('.hero'):document.getElementById(m.sectionId);if(!section)return;const figures=[...section.querySelectorAll('figure')].filter(n=>n.querySelector('img')&&!n.closest('[data-uds-free-canvas]')||n.querySelector('img'));const images=[...section.querySelectorAll('img')].filter(n=>!n.closest('figure'));const photos=[...new Set([...figures,...images])].slice(0,5);if(photos.length<5){parent.postMessage({type:'uds-canvas-fan-error',message:'Для веера в выбранной секции нужно минимум пять фотографий'},'*');return}send({type:'uds-canvas-fan',sectionId:m.sectionId,photos:photos.map(key)})}if(m.type==='uds-canvas-select-element'){const n=[...document.querySelectorAll('[data-uds-element]')].find(x=>x.dataset.udsElement===m.elementId);if(n)pick(n)}if(m.type==='uds-canvas-select-key'){const n=candidates().find(x=>key(x)===m.key);if(n)pick(n)}if(m.type==='uds-canvas-select-block'){const block=[...document.querySelectorAll('[data-uds-block]')].find(x=>x.dataset.udsBlock===m.blockId);const n=block?.querySelector('h2,h3,p');if(n)pick(n)}if(m.type==='uds-canvas-select-duplicate'){const original=candidates().find(n=>key(n)===m.key);const duplicate=original?.nextElementSibling;if(duplicate&&candidates().includes(duplicate))pick(duplicate)}if(m.type==='uds-canvas-preview'){const n=candidates().find(x=>key(x)===m.key);if(!n)return;const p=m.patch||{};if(typeof p.text==='string')n.textContent=p.text;if(typeof p.alt==='string'&&n.tagName==='IMG')n.alt=p.alt.slice(0,240);if(typeof p.href==='string'&&n.matches('a')&&!p.href.startsWith('//')&&/^(?:https?:\\/\\/|mailto:|tel:|\\/(?!\\/)|#)/i.test(p.href))n.setAttribute('href',p.href.slice(0,2048));if(/^#[\\da-f]{6}$/i.test(p.color||''))n.style.color=p.color;if(/^#[\da-f]{6}$/i.test(p.background||''))n.style.backgroundColor=p.background;if(Number.isFinite(+p.translateX)||Number.isFinite(+p.translateY)){const x=Math.max(-1600,Math.min(1600,Number(p.translateX)||0)),y=Math.max(-1200,Math.min(1200,Number(p.translateY)||0));n.style.translate=n.closest('[data-uds-free-canvas]')?'calc(-50% + '+x+'px) calc(-50% + '+y+'px)':x+'px '+y+'px';}if(Number.isFinite(+p.rotation))n.style.rotate=Math.max(-45,Math.min(45,+p.rotation))+'deg';if(Number.isFinite(+p.fontSize))n.style.fontSize=Math.max(12,Math.min(96,+p.fontSize))+'px';if(Number.isFinite(+p.opacity))n.style.opacity=Math.max(0,Math.min(1,+p.opacity));if(p.width===null)n.style.width='';else if(Number.isFinite(+p.width))n.style.width=Math.max(0,Math.min(1600,+p.width))+'px';if(p.height===null)n.style.height='';else if(Number.isFinite(+p.height))n.style.height=Math.max(0,Math.min(1200,+p.height))+'px';if(['left','center','right'].includes(p.align))n.style.textAlign=p.align;if(p.tag&&['h2','h3','p','a','button'].includes(p.tag)){const r=document.createElement(p.tag);for(const a of [...n.attributes])r.setAttribute(a.name,a.value);r.textContent=n.textContent;n.replaceWith(r);pick(r)}}});refresh()})();<\/script>`;
const CANVAS_DRAG_SCRIPT = `<script>(()=>{const selector='h1,h2,h3,h4,p,blockquote,a,button,li,img,figure,svg,span,strong,em,dialog,[role=dialog],section.ds-section,.hero,.ds-card,.item,.spotlight,.tool,.bento__cell,nav,.site-head,footer,.foot,address,form,.form,.uds-added-element';const nodes=()=>[...document.querySelectorAll(selector)].filter(n=>(n.textContent.trim()||n.matches('img,figure,svg,dialog,[role=dialog],section.ds-section,.hero,.ds-card,.item,.spotlight,.tool,.bento__cell,nav,.site-head,footer,.foot,address,form,.form,.uds-added-element'))&&(!n.children.length||/^H[1-4]$/.test(n.tagName)||n.matches('img,figure,svg,dialog,[role=dialog],section.ds-section,.hero,.ds-card,.item,.spotlight,.tool,.bento__cell,nav,.site-head,footer,.foot,address,form,.form,.uds-added-element'))&&!n.closest('.uds-arrange-tag'));const path=n=>{const parts=[];while(n&&n!==document.body){const p=n.parentElement;if(!p)return'';parts.unshift([...p.children].filter(c=>!c.classList.contains('uds-arrange-tag')).indexOf(n));n=p}return parts.join('.')};const send=(payload,keys)=>parent.postMessage(typeof payload==='string'?{type:'uds-arrange',kind:'canvas-order',group:payload,keys}:payload,'*');let drag=null;const candidate=e=>e.target.closest?.('.uds-added-element,.item,.ds-card,.spotlight,.tool,.bento__cell,[data-uds-element]')||e.target.closest?.(selector);const atPoint=(x,y,ignore=drag?.node)=>document.elementsFromPoint(x,y).map(el=>el.closest?.(selector)).find(n=>n&&n!==ignore&&nodes().includes(n));const translation=n=>{const value=getComputedStyle(n).translate;if(!value||value==='none')return[0,0];const parts=value.split(/\\s+/).map(parseFloat);return[Number.isFinite(parts[0])?parts[0]:0,Number.isFinite(parts[1])?parts[1]:0]};const dragDelta=(state,e)=>{let x=e.clientX-state.x,y=e.clientY-state.y;if(state.bounds){const minX=state.bounds.left-state.rect.left,maxX=state.bounds.right-state.rect.right,minY=state.bounds.top-state.rect.top,maxY=state.bounds.bottom-state.rect.bottom;x=maxX>=minX?Math.max(minX,Math.min(maxX,x)):0;y=maxY>=minY?Math.max(minY,Math.min(maxY,y)):0}return[x,y]};document.addEventListener('dragstart',e=>{if(drag){e.preventDefault();e.stopImmediatePropagation()}},true);nodes().forEach(n=>n.classList.add('uds-canvas-draggable'));document.addEventListener('pointerdown',e=>{const n=candidate(e);if(!n||!nodes().includes(n)||e.target.closest('.uds-arrange-tag,[contenteditable=true]')||n.matches('dialog,[role=dialog]'))return;const [baseX,baseY]=translation(n),rect=n.getBoundingClientRect(),container=n.parentElement?.closest('section,.hero,.site-head,nav,footer,.foot,main'),bounds=container?.getBoundingClientRect(),freeCanvas=n.closest('[data-uds-free-canvas]');drag={node:n,id:e.pointerId,x:e.clientX,y:e.clientY,baseX,baseY,rect,bounds:null,freeCanvas,freeSection:freeCanvas?.closest('section'),active:false};},{capture:true,passive:true});document.addEventListener('pointermove',e=>{if(!drag||e.pointerId!==drag.id)return;if(!drag.active&&Math.hypot(e.clientX-drag.x,e.clientY-drag.y)<7)return;const n=drag.node;if(!drag.active){drag.active=true;n.classList.add('uds-canvas-dragging')}e.preventDefault();const [dx,dy]=dragDelta(drag,e);if(drag.freeCanvas&&drag.freeSection){const r=drag.freeSection.getBoundingClientRect();n.style.left=Math.max(0,Math.min(100,(e.clientX-r.left)/Math.max(1,r.width)*100))+'%';n.style.top=Math.max(0,Math.min(100,(e.clientY-r.top)/Math.max(1,r.height)*100))+'%'}else n.style.translate=Math.max(-1600,Math.min(1600,drag.baseX+dx))+'px '+Math.max(-1200,Math.min(1200,drag.baseY+dy))+'px';const target=atPoint(e.clientX,e.clientY);document.querySelectorAll('.uds-canvas-drop').forEach(x=>x.classList.remove('uds-canvas-drop'));if(target&&target!==n&&nodes().includes(target)&&target.parentElement===n.parentElement)target.classList.add('uds-canvas-drop');},{capture:true,passive:false});document.addEventListener('pointerup',e=>{if(!drag||e.pointerId!==drag.id)return;const state=drag;drag=null;if(!state.active)return;document.documentElement.dataset.udsCanvasDragged='1';setTimeout(()=>delete document.documentElement.dataset.udsCanvasDragged,500);const n=state.node;let target=atPoint(e.clientX,e.clientY,state.node);if(n.matches('li.item')){const sibling=nodes().find(x=>x!==n&&x.matches('li.item')&&x.parentElement===n.parentElement&&(()=>{const r=x.getBoundingClientRect();return e.clientX>=r.left&&e.clientX<=r.right&&e.clientY>=r.top&&e.clientY<=r.bottom})());if(sibling)target=sibling}n.classList.remove('uds-canvas-dragging');document.querySelectorAll('.uds-canvas-drop').forEach(x=>x.classList.remove('uds-canvas-drop'));const fromSection=n.closest('section'),sourceHeader=n.closest('.site-head,nav'),toSection=target?.closest('section');if(target&&(!fromSection?Boolean(sourceHeader):true)&&toSection&&fromSection!==toSection&&!n.matches('section,.hero')){const rect=toSection.getBoundingClientRect();send({type:'uds-canvas-move',key:n.dataset.udsEditKey,elementId:n.closest('[data-uds-element]')?.dataset.udsElement||'',fromSectionId:fromSection?(fromSection.classList.contains('hero')?'hero':fromSection.id):'header',sectionId:toSection.classList.contains('hero')?'hero':toSection.id,x:Math.max(0,Math.min(100,(e.clientX-rect.left)/Math.max(1,rect.width)*100)),y:Math.max(0,Math.min(100,(e.clientY-rect.top)/Math.max(1,rect.height)*100))});return}if(target&&toSection&&fromSection===toSection&&!n.matches('section,.hero')&&target.parentElement!==n.parentElement){const rect=toSection.getBoundingClientRect();send({type:'uds-canvas-move',key:n.dataset.udsEditKey,elementId:n.closest('[data-uds-element]')?.dataset.udsElement||'',fromSectionId:fromSection.classList.contains('hero')?'hero':fromSection.id,sectionId:fromSection.classList.contains('hero')?'hero':fromSection.id,x:Math.max(0,Math.min(100,(e.clientX-rect.left)/Math.max(1,rect.width)*100)),y:Math.max(0,Math.min(100,(e.clientY-rect.top)/Math.max(1,rect.height)*100))});return}if(state.freeCanvas&&state.freeSection&&toSection===fromSection){const rect=state.freeSection.getBoundingClientRect();send({type:'uds-canvas-move',key:n.dataset.udsEditKey,elementId:n.closest('[data-uds-element]')?.dataset.udsElement||'',fromSectionId:fromSection.classList.contains('hero')?'hero':fromSection.id,sectionId:fromSection.classList.contains('hero')?'hero':fromSection.id,x:Math.max(0,Math.min(100,(e.clientX-rect.left)/Math.max(1,rect.width)*100)),y:Math.max(0,Math.min(100,(e.clientY-rect.top)/Math.max(1,rect.height)*100))});return}if(!target||target===n||!nodes().includes(target)||target.parentElement!==n.parentElement){send({type:'uds-canvas-position',key:n.dataset.udsEditKey,translateX:Math.max(-1600,Math.min(1600,state.baseX+dragDelta(state,e)[0])),translateY:Math.max(-1200,Math.min(1200,state.baseY+dragDelta(state,e)[1]))});return}if(n.matches('li.item')&&target?.matches('li.item')&&target.parentElement===n.parentElement){const from=Number(n.dataset.udsItemIndex),to=Number(target.dataset.udsItemIndex);if(Number.isInteger(from)&&Number.isInteger(to))send({type:'uds-arrange',kind:'item',from,to});return}const siblings=nodes().filter(x=>x.parentElement===n.parentElement),rect=target.getBoundingClientRect(),layout=getComputedStyle(n.parentElement),horizontal=(layout.display==='flex'&&layout.flexDirection.startsWith('row'))||(layout.display==='grid'&&layout.gridTemplateColumns.split(' ').length>1),after=horizontal?e.clientX>rect.left+rect.width/2:e.clientY>rect.top+rect.height/2;const ordered=siblings.filter(x=>x!==n);ordered.splice(ordered.indexOf(target)+(after?1:0),0,n);const keys=ordered.map(x=>x.dataset.udsEditKey);if(keys.length<2||keys.some(k=>!/^u:[\\w-]+:\\d+$/.test(k||'')))return;send('path:'+path(n.parentElement),keys);},{capture:true,passive:true});document.addEventListener('pointercancel',()=>{if(drag?.active){drag.node.classList.remove('uds-canvas-dragging');drag.node.style.translate=drag.baseX||drag.baseY?drag.baseX+'px '+drag.baseY+'px':''}drag=null;document.querySelectorAll('.uds-canvas-drop').forEach(x=>x.classList.remove('uds-canvas-drop'));});const style=document.createElement('style');style.textContent='.uds-canvas-draggable{cursor:grab!important;touch-action:none}.uds-canvas-dragging{opacity:.45!important;cursor:grabbing!important}.uds-canvas-drop{outline:3px solid #3b6cff!important;outline-offset:3px!important}';document.head.append(style)})();<\/script>`;
const CANVAS_RESIZE_SCRIPT = `<script>(()=>{const handle=document.createElement('button');handle.type='button';handle.className='uds-arrange-tag uds-resize-handle';handle.setAttribute('aria-label','Изменить размер элемента');handle.title='Тяните, чтобы изменить размер · Shift — свободные пропорции';handle.style.cssText='position:fixed;z-index:2147483647;width:18px;height:18px;padding:0;border:2px solid #fff;border-radius:5px;background:#3478f6;box-shadow:0 1px 8px #0008;touch-action:none;cursor:nwse-resize;display:none';document.body.append(handle);let selected=null,drag=null,placeFrame=0;const schedulePlace=()=>{if(placeFrame)return;placeFrame=requestAnimationFrame(()=>{placeFrame=0;place()})};const fitPhoto=n=>{if(!n)return;const img=n.matches('img')?n:n.querySelector('img');if(!img)return;if(img===n){img.style.objectFit='cover';img.style.maxWidth='none';const frame=n.closest('figure,.uds-added-element--image,[class*="media"],[class*="image"],[class*="visual"],[class*="photo"]');if(frame&&frame!==n){frame.style.width=n.style.width;frame.style.height=n.style.height;frame.style.boxSizing='border-box';frame.style.overflow='hidden';frame.style.background='transparent';if(frame.querySelector(':scope > figcaption'))n.style.height='calc(100% - 2.5em)'}return}if(!n.matches('figure,.uds-added-element--image')&&n.children.length>1)return;n.style.overflow='hidden';n.style.background='transparent';img.style.width='100%';img.style.height=n.querySelector(':scope > figcaption')?'calc(100% - 2.5em)':'100%';img.style.maxWidth='none';img.style.maxHeight='none';img.style.objectFit='cover';img.style.display='block'};const place=()=>{if(!selected){handle.style.display='none';return}if(drag)return;const r=selected.getBoundingClientRect();handle.style.left=Math.max(0,Math.min(innerWidth-18,r.right-9))+'px';handle.style.top=Math.max(0,Math.min(innerHeight-18,r.bottom-9))+'px';handle.style.display='block'};const observer=new MutationObserver(()=>{const next=document.querySelector('.uds-edit-selected');if(next!==selected){selected=next;place()}});observer.observe(document.documentElement,{subtree:true,attributes:true,attributeFilter:['class']});addEventListener('scroll',schedulePlace,true);addEventListener('resize',schedulePlace);handle.addEventListener('pointerdown',e=>{if(!selected||e.button!==0)return;e.preventDefault();e.stopPropagation();const r=selected.getBoundingClientRect(),photo=selected.matches('img,figure')||Boolean(selected.querySelector('img'));drag={id:e.pointerId,node:selected,x:e.clientX,y:e.clientY,width:r.width,height:r.height,ratio:r.width/Math.max(1,r.height),photo,display:getComputedStyle(selected).display,scrollX,scrollY};handle.setPointerCapture(e.pointerId);parent.postMessage({type:'uds-canvas-resize-start'},'*')});handle.addEventListener('pointermove',e=>{if(!drag||e.pointerId!==drag.id)return;e.preventDefault();let width=Math.max(40,Math.min(1600,drag.width+e.clientX-drag.x)),height=Math.max(24,Math.min(1200,drag.height+e.clientY-drag.y));if(drag.photo&&!e.shiftKey)height=Math.max(24,Math.min(1200,width/drag.ratio));const n=drag.node;if(drag.display==='inline')n.style.display='inline-block';n.style.boxSizing='border-box';n.style.width=width+'px';n.style.height=height+'px';fitPhoto(n);const r=n.getBoundingClientRect();handle.style.left=Math.max(0,Math.min(innerWidth-18,r.right-9))+'px';handle.style.top=Math.max(0,Math.min(innerHeight-18,r.bottom-9))+'px'});const finish=e=>{if(!drag||(e.pointerId!=null&&e.pointerId!==drag.id))return;const state=drag;drag=null;parent.postMessage({type:'uds-canvas-resize-end'},'*');const r=state.node.getBoundingClientRect();parent.postMessage({type:'uds-canvas-resize',key:state.node.dataset.udsEditKey,width:Math.round(r.width),height:Math.round(r.height),boxSizing:'border-box',scrollX:state.scrollX,scrollY:state.scrollY},'*');place()};handle.addEventListener('pointerup',finish);handle.addEventListener('pointercancel',finish);handle.addEventListener('lostpointercapture',finish);addEventListener('pointerup',finish,true);addEventListener('pointercancel',finish,true);})();<\/script>`;
const PREVIEW_SCROLL_SCRIPT = "<script>(()=>{let timer=0,restoreSequence=0,userNavigated=false;addEventListener('scroll',()=>{clearTimeout(timer);timer=setTimeout(()=>parent.postMessage({type:'uds-canvas-scroll',x:scrollX,y:scrollY},'*'),40)},{passive:true});const markNavigation=()=>{userNavigated=true;restoreSequence++};addEventListener('wheel',markNavigation,{passive:true});addEventListener('touchstart',markNavigation,{passive:true});addEventListener('keydown',e=>{if([' ','PageUp','PageDown','Home','End','ArrowUp','ArrowDown'].includes(e.key))markNavigation()},true);const afterLayout=()=>new Promise(resolve=>{let done=false;const finish=()=>{if(done)return;done=true;requestAnimationFrame(()=>requestAnimationFrame(resolve))};if(document.fonts&&document.fonts.ready)Promise.race([document.fonts.ready,new Promise(r=>setTimeout(r,350))]).then(finish);else finish()});afterLayout().then(()=>parent.postMessage({type:'uds-canvas-preview-ready'},'*'));addEventListener('message',e=>{const m=e.data;if(m?.type!=='uds-canvas-restore-scroll'||!Number.isFinite(m.x)||!Number.isFinite(m.y)||userNavigated)return;const sequence=++restoreSequence,x=Math.max(0,m.x),y=Math.max(0,m.y);afterLayout().then(()=>{if(sequence!==restoreSequence||userNavigated)return;const style=document.documentElement.style,previous=style.getPropertyValue('scroll-behavior'),priority=style.getPropertyPriority('scroll-behavior'),anchor=style.getPropertyValue('overflow-anchor'),anchorPriority=style.getPropertyPriority('overflow-anchor');style.setProperty('scroll-behavior','auto','important');style.setProperty('overflow-anchor','none','important');document.documentElement.getBoundingClientRect();scrollTo({left:x,top:y,behavior:'instant'});requestAnimationFrame(()=>requestAnimationFrame(()=>{if(previous)style.setProperty('scroll-behavior',previous,priority);else style.removeProperty('scroll-behavior');if(anchor)style.setProperty('overflow-anchor',anchor,anchorPriority);else style.removeProperty('overflow-anchor');parent.postMessage({type:'uds-canvas-scroll-restored',x:scrollX,y:scrollY,targetX:x,targetY:y},'*')}))})})})();</script>";
function previewHtml(html) {
  const scripts = PREVIEW_SCROLL_SCRIPT + (arrangeMode ? ARRANGE_SCRIPT + CANVAS_DRAG_SCRIPT + CANVAS_SCRIPT + CANVAS_RESIZE_SCRIPT : '');
  return html.replace(/<\/body>(?![\s\S]*<\/body>)/, scripts + '</body>');
}
let canvasAspectRatio = 0;
let selectedCanvasKey = '';
let activeCanvasBreakpoint = 'all';
let canvasInspectorOpen = false;
let canvasStyleClipboard = null;
let canvasPositionClipboard = null;
let pendingCanvasBlockId = '';
let pendingCanvasDuplicateKey = '';
let pendingCanvasElementId = '';
let pendingCanvasImageTarget = null;
let selectedCanvasMeta = null;
const canvasUndo = [], canvasRedo = [];
const canvasSnapshot = () => JSON.stringify(state.raw);
let canvasFormBefore = null;
$('#form').addEventListener('focusin', e => { if (e.target.matches('input,select,textarea')) canvasFormBefore = canvasSnapshot(); });
$('#form').addEventListener('focusout', e => {
  if (!e.target.matches('input,select,textarea') || (e.relatedTarget && $('#form').contains(e.relatedTarget))) return;
  const before = canvasFormBefore; canvasFormBefore = null;
  setTimeout(() => { if (before && before !== canvasSnapshot()) { canvasUndo.push(before); if (canvasUndo.length > 60) canvasUndo.shift(); canvasRedo.length = 0; refreshCanvasHistory(); } }, 0);
});
function refreshCanvasHistory() {
  $('#canvas-undo').disabled = !canvasUndo.length;
  $('#canvas-redo').disabled = !canvasRedo.length;
}
const RESPONSIVE_CANVAS_KEYS = new Set(['width', 'height', 'fontSize', 'rotation', 'translateX', 'translateY', 'opacity', 'align', 'color', 'background', 'shape', 'animation', 'elementStyle', 'buttonStyle']);
function canvasEditForBreakpoint(key, breakpoint = activeCanvasBreakpoint) {
  const edit = { ...(state.raw.canvasEdits?.[key] || {}) };
  if (breakpoint === 'all') return edit;
  const responsive = state.raw.canvasResponsiveEdits || {};
  for (const range of ['desktop', 'tablet', 'mobile']) {
    Object.assign(edit, responsive[range]?.[key] || {});
    if (range === breakpoint) break;
  }
  return edit;
}
function storeCanvasEditPatch(key, patch, breakpoint = activeCanvasBreakpoint) {
  const responsivePatch = breakpoint === 'all' ? {} : Object.fromEntries(Object.entries(patch).filter(([name]) => RESPONSIVE_CANVAS_KEYS.has(name)));
  const globalPatch = { ...patch };
  for (const name of Object.keys(responsivePatch)) delete globalPatch[name];
  if (Object.keys(globalPatch).length) state.raw.canvasEdits = { ...(state.raw.canvasEdits || {}), [key]: { ...(state.raw.canvasEdits?.[key] || {}), ...globalPatch } };
  if (Object.keys(responsivePatch).length) {
    // Keep an empty global entry so the shared canvas runtime assigns a stable DOM key before responsive styles run.
    if (!state.raw.canvasEdits?.[key]) state.raw.canvasEdits = { ...(state.raw.canvasEdits || {}), [key]: {} };
    const responsive = { ...(state.raw.canvasResponsiveEdits || {}) };
    responsive[breakpoint] = { ...(responsive[breakpoint] || {}), [key]: { ...(responsive[breakpoint]?.[key] || {}), ...responsivePatch } };
    state.raw.canvasResponsiveEdits = responsive;
  }
}
function canvasColorHex(value, fallback) {
  if (/^#[\da-f]{6}$/i.test(value || '')) return value;
  const match = String(value || '').match(/^rgba?\(\s*(\d+)\D+(\d+)\D+(\d+)(?:\D+([\d.]+))?/i);
  if (!match || (match[4] !== undefined && Number(match[4]) < .15)) return fallback;
  return '#' + match.slice(1, 4).map(channel => Math.max(0, Math.min(255, Number(channel))).toString(16).padStart(2, '0')).join('');
}
function rememberCanvasChange() {
  canvasUndo.push(canvasSnapshot()); if (canvasUndo.length > 60) canvasUndo.shift();
  canvasRedo.length = 0; refreshCanvasHistory();
}
function refreshCanvasOverlapLayers(sectionId = selectedCanvasMeta?.sectionId) {
  const row = $('#canvas-overlap-list-row'), select = $('#canvas-overlap-layers');
  const entries = Object.entries(state.raw.canvasMoves || {}).filter(([, move]) => move?.sectionId === sectionId)
    .sort(([keyA], [keyB]) => (Number(state.raw.canvasEdits?.[keyB]?.zIndex) || 0) - (Number(state.raw.canvasEdits?.[keyA]?.zIndex) || 0));
  row.hidden = !sectionId || entries.length < 2;
  const labels = new Map([...$('#canvas-layers').options].map(option => [option.value, option.textContent]));
  select.replaceChildren(...entries.map(([key], index) => new Option(`${index + 1}. ${labels.get(key) || key}`, key, false, key === selectedCanvasKey)));
}
function setCanvasSelection(info) {
  if (!info || !/^(?:\d+(?:\.\d+)*|u:[\w-]+:\d+)$/.test(info.key || '')) return;
  const sameSelection = selectedCanvasKey === info.key;
  selectedCanvasKey = info.key; selectedCanvasMeta = info;
  const edit = canvasEditForBreakpoint(selectedCanvasKey);
  const customElement = info.elementId && info.sectionId
    ? (state.raw.canvasElements?.[info.sectionId] || []).find(item => item.id === info.elementId)
    : null;
  const customDefault = info.elementId ? state.raw.canvasElementDefaults?.[info.elementId]?.item : null;
  const customContentChanged = Boolean(customElement && customDefault && JSON.stringify(customElement) !== JSON.stringify(customDefault));
  $('#canvas-inspector').hidden = !canvasInspectorOpen;
  $('#canvas-selected-label').textContent = info.label || info.tag || 'Элемент';
  $('#canvas-breakpoint').value = activeCanvasBreakpoint;
  $('#canvas-options-trigger').hidden = false;
  const textless = ['img','figure','svg','dialog'].includes(info.tag) && !customElement;
  $('#canvas-text').closest('label').hidden = textless || (info.layout && !customElement);
  $('#canvas-font-size-field').hidden = textless || (info.layout && !customElement);
  $('#canvas-button-style-field').hidden = !(info.button || customElement?.type === 'button');
  const linkElement = info.tag === 'a' || customElement?.type === 'button';
  $('#canvas-href-field').hidden = !linkElement;
  if (!sameSelection || document.activeElement !== $('#canvas-href')) $('#canvas-href').value = edit.href ?? customElement?.href ?? info.href ?? '';
  const photoElement = ['img','figure'].includes(info.tag) || customElement?.type === 'image';
  $('#canvas-element-style-field').hidden = Boolean(info.button || customElement?.type === 'button');
  const elementStyles = photoElement
    ? [['inherit','По умолчанию'],['photo-frame','Фоторамка'],['polaroid','Полароид'],['monochrome','Чёрно-белое'],['warm','Тёплый тон'],['cinematic','Кинематографичное']]
    : [['inherit','По умолчанию'],['soft','Мягкая карточка'],['outline','Контур'],['glass','Стекло'],['accent','Акцентная заливка'],['quote','Цитата']];
  const elementStyle = $('#canvas-element-style');
  elementStyle.replaceChildren(...elementStyles.map(([value,label]) => new Option(label,value)));
  elementStyle.value = elementStyles.some(([value]) => value === edit.elementStyle) ? edit.elementStyle : 'inherit';
  const shapeControl = $('#canvas-shape');
  const shapeOptions = photoElement
    ? [['auto', 'Прямоугольник со скруглением']]
    : [['auto', 'По умолчанию'], ['square', 'Прямые углы'], ['soft', 'Мягкие углы'], ['round', 'Скруглённый'], ['pill', 'Капсула'], ['circle', 'Круглая маска']];
  shapeControl.replaceChildren(...shapeOptions.map(([value, label]) => new Option(label, value)));
  shapeControl.disabled = photoElement;
  shapeControl.value = photoElement ? 'auto' : edit.shape || 'auto';
  $('#canvas-button-style').value = edit.buttonStyle || 'inherit';
  $('#canvas-animation').value = edit.animation || 'none';
  if (!sameSelection || document.activeElement !== $('#canvas-text')) $('#canvas-text').value = edit.text ?? (customElement
    ? (customElement.type === 'card' && info.tag !== 'h3' ? customElement.text : customElement.title || customElement.text)
    : info.text) ?? '';
  $('#canvas-alt-field').hidden = info.tag !== 'img' && customElement?.type !== 'image';
  if (!sameSelection || document.activeElement !== $('#canvas-alt')) $('#canvas-alt').value = edit.alt ?? info.alt ?? customElement?.alt ?? '';
  $('#canvas-color').value = canvasColorHex(edit.color || info.color, '#202329');
  $('#canvas-background').value = canvasColorHex(edit.background || info.background, '#ffffff');
  const size = Number(edit.fontSize || info.fontSize || 24);
  $('#canvas-size').value = String(Math.max(12, Math.min(96, size)));
  $('#canvas-size-out').value = `${$('#canvas-size').value} px`;
  const opacity = Math.max(0, Math.min(1, Number(edit.opacity ?? info.opacity ?? 1)));
  $('#canvas-opacity').value = String(Math.round(opacity * 100));
  $('#canvas-opacity-out').value = `${$('#canvas-opacity').value}%`;
  $('#canvas-width').value = edit.width ?? Math.round(info.rect?.width || 0);
  $('#canvas-height').value = edit.height ?? Math.round(info.rect?.height || 0);
  const currentWidth = Number($('#canvas-width').value), currentHeight = Number($('#canvas-height').value);
  canvasAspectRatio = currentWidth > 0 && currentHeight > 0 ? currentWidth / currentHeight : 0;
  const rotation = Math.max(-45, Math.min(45, Number(edit.rotation || 0)));
  $('#canvas-rotation').value = String(rotation);
  $('#canvas-rotation-out').value = `${rotation}°`;
  const offsetX = Number(edit.translateX || 0);
  const offsetY = Number(edit.translateY || 0);
  $('#canvas-offset-x').value = String(Math.max(-1600, Math.min(1600, Number.isFinite(offsetX) ? offsetX : 0)));
  $('#canvas-offset-y').value = String(Math.max(-1200, Math.min(1200, Number.isFinite(offsetY) ? offsetY : 0)));
  const placementRow = $('#canvas-block-placement-row');
  placementRow.hidden = !info.blockId;
  if (info.blockId) {
    const block = (state.raw.canvasBlocks || []).find(item => item.id === info.blockId);
    const available = result?.concept?.homepage?.sectionOrder || [];
    const labels = { about: 'О нас', items: 'Каталог', advantages: 'Преимущества', process: 'Этапы работы', gallery: 'Галерея', faq: 'Вопросы и ответы' };
    const positions = [['hero', 'Первый экран'], ...available.filter(id => id !== 'contact').map(id => [id, labels[id] || id]), ['contact', 'Перед контактами']];
    const select = $('#canvas-block-placement');
    select.replaceChildren(...positions.map(([value, label]) => new Option(label, value)));
    select.value = positions.some(([value]) => value === block?.after) ? block.after : 'contact';
  }
  const layer = $('#canvas-layers');
  for (const option of layer.options) option.selected = option.value === selectedCanvasKey;
  refreshCanvasOverlapLayers(info.sectionId);
  $('#canvas-paste-style').disabled = !canvasStyleClipboard;
  $('#canvas-paste-position').disabled = !canvasPositionClipboard;
  $('#canvas-reset-edit').disabled = !state.raw.canvasEdits?.[selectedCanvasKey] && !state.raw.canvasMoves?.[selectedCanvasKey] && !customContentChanged && !['desktop','tablet','mobile'].some(range => state.raw.canvasResponsiveEdits?.[range]?.[selectedCanvasKey]);
  $('#canvas-reset-breakpoint').disabled = activeCanvasBreakpoint === 'all' || !state.raw.canvasResponsiveEdits?.[activeCanvasBreakpoint]?.[selectedCanvasKey];
  const moved = Boolean(state.raw.canvasMoves?.[selectedCanvasKey]);
  $('#canvas-layer-actions').hidden = !moved && !info.sectionId;
  $('#canvas-bring-front').hidden = !moved; $('#canvas-send-back').hidden = !moved;
  $('#canvas-menu').querySelectorAll('[data-canvas-menu^="tag-"]').forEach(button => { button.disabled = ['img','figure','svg','dialog'].includes(info.tag)||info.layout; });
  $('#canvas-menu').querySelectorAll('[data-canvas-menu^="align-"]').forEach(button => { button.disabled = ['img','figure','svg','dialog'].includes(info.tag)||info.layout; });
  $('#canvas-menu').querySelectorAll('[data-canvas-menu^="replace-"]').forEach(button => { button.disabled = !info.sectionId || (info.layout && !info.elementId); });
}
function canvasPreview(patch) {
  $('#frame').contentWindow?.postMessage({ type: 'uds-canvas-preview', key: selectedCanvasKey, patch }, '*');
}
function safeCanvasHref(value) {
  const href = String(value ?? '').trim().slice(0, 2048);
  return /^(?:https?:\/\/|mailto:|tel:|\/(?!\/)|#)/i.test(href) ? href : '';
}
function commitCanvasEdit(patch) {
  if (!selectedCanvasKey) return;
  if (typeof patch.href === 'string') {
    patch = { ...patch, href: safeCanvasHref(patch.href) };
    if (!patch.href) { toast('Укажите http(s)-адрес, почту, телефон или якорь #раздел'); return; }
  }
  if (selectedCanvasMeta?.elementId && selectedCanvasMeta?.sectionId && (typeof patch.text === 'string' || typeof patch.alt === 'string' || typeof patch.href === 'string')) {
    const sectionId = selectedCanvasMeta.sectionId, elementId = selectedCanvasMeta.elementId;
    const items = [...(state.raw.canvasElements?.[sectionId] || [])];
    const index = items.findIndex(item => item.id === elementId);
    if (index >= 0) {
      const item = { ...items[index] };
      if (typeof patch.alt === 'string') item.alt = patch.alt.slice(0, 240);
      if (typeof patch.href === 'string' && item.type === 'button') item.href = patch.href;
      if (typeof patch.text === 'string') {
        if (item.type === 'button' || item.type === 'image' || item.type === 'heading' || /^h[1-4]$/.test(selectedCanvasMeta.tag || '') || selectedCanvasMeta.tag === 'figcaption') item.title = patch.text.slice(0, 180);
        else item.text = patch.text.slice(0, 1200);
      }
      items[index] = item; rememberCanvasChange();
      state.raw.canvasElements = { ...(state.raw.canvasElements || {}), [sectionId]: items };
      const original = state.raw.canvasElementDefaults?.[elementId]?.item;
      if (original && JSON.stringify(item) !== JSON.stringify(original)) $('#canvas-reset-edit').disabled = false;
      run(); return;
    }
  }
  rememberCanvasChange();
  storeCanvasEditPatch(selectedCanvasKey, patch);
  run();
}
function addCanvasBlock(type = 'text') {
  rememberCanvasChange();
  const names = { text: ['Новый раздел', 'Добавьте содержание этого блока.'], quote: ['Цитата', 'Ваша цитата появится здесь.'], features: ['Преимущества', 'Коротко расскажите, чем вы полезны.'], cta: ['Следующий шаг', 'Подскажите посетителю, что сделать дальше.'] };
  const [title, text] = names[type] || names.text;
  const id = `canvas-${Date.now().toString(36)}`;
  state.raw.canvasBlocks = [...(state.raw.canvasBlocks || []), { id, type, title, text }];
  pendingCanvasBlockId = id;
  run(); toast('Блок добавлен перед контактами');
}
function saveCanvasElementDefault(sectionId, item) {
  if (!sectionId || !item?.id) return;
  state.raw.canvasElementDefaults = {
    ...(state.raw.canvasElementDefaults || {}),
    [item.id]: { sectionId, item: structuredClone(item) },
  };
}
function addCanvasElement(type, sectionId, alreadyRemembered = false) {
  if (!sectionId || !['card', 'button', 'image', 'text', 'heading'].includes(type)) { toast('Сначала выберите секцию, куда добавить элемент'); return; }
  const id = `element-${Date.now().toString(36)}`;
  const item = type === 'button'
    ? { id, type, title: 'Новая кнопка', text: '', href: '#contact' }
    : type === 'image'
      ? { id, type, title: 'Новое фото', alt: 'Иллюстрация к секции', src: '' }
      : { id, type: 'card', title: 'Новая карточка', text: 'Добавьте описание карточки.' };
  if (!alreadyRemembered) rememberCanvasChange();
  saveCanvasElementDefault(sectionId, item);
  state.raw.canvasElements = { ...(state.raw.canvasElements || {}), [sectionId]: [...(state.raw.canvasElements?.[sectionId] || []), item] };
  pendingCanvasElementId = id;
  if (type === 'image') pendingCanvasImageTarget = { sectionId, id };
  run();
  if (type === 'image') $('#canvas-element-image-file').click();
  toast(type === 'image' ? 'Выберите изображение для секции' : 'Элемент добавлен в выбранную секцию');
}
function executeCanvasCommand() {
  const input = $('#canvas-command');
  const command = input.value.trim();
  const add = command.match(/^(?:добавь|добавить|вставь)\s+(текст|заголовок)\s*:\s*(.+)$/i);
  if (add) {
    const sectionId = selectedCanvasMeta?.sectionId;
    if (!sectionId) { toast('Сначала выберите секцию на холсте, затем повторите команду'); return; }
    const id = `element-${Date.now().toString(36)}`;
    const value = add[2].slice(0, 1200);
    const item = add[1].toLowerCase() === 'заголовок'
      ? { id, type: 'heading', title: value, text: '' }
      : { id, type: 'text', title: '', text: value };
    rememberCanvasChange();
    saveCanvasElementDefault(sectionId, item);
    state.raw.canvasElements = { ...(state.raw.canvasElements || {}), [sectionId]: [...(state.raw.canvasElements?.[sectionId] || []), item] };
    pendingCanvasElementId = id; run(); input.value = '';
    toast(add[1].toLowerCase() === 'заголовок' ? 'Заголовок добавлен и выделен' : 'Текст добавлен и выделен');
    return;
  }
  if (/^(?:убери|скрой)\s+(?:выбранный элемент|выбранный|элемент|иллюстрацию|фото)$/i.test(command)) {
    if (!selectedCanvasKey) { toast('Сначала выберите элемент, который нужно скрыть'); return; }
    rememberCanvasChange();
    state.raw.canvasEdits = { ...(state.raw.canvasEdits || {}), [selectedCanvasKey]: { ...(state.raw.canvasEdits?.[selectedCanvasKey] || {}), hidden: true } };
    run(); toast('Элемент скрыт; его настройки сохранены. Выберите его в списке слоёв, чтобы вернуть.');
    return;
  }
  if (/^(?:верни|покажи)\s+(?:выбранный элемент|выбранный|элемент|иллюстрацию|фото)$/i.test(command)) {
    if (!selectedCanvasKey) { toast('Выберите скрытый элемент в списке слоёв, чтобы вернуть его'); return; }
    rememberCanvasChange();
    state.raw.canvasEdits = { ...(state.raw.canvasEdits || {}), [selectedCanvasKey]: { ...(state.raw.canvasEdits?.[selectedCanvasKey] || {}), hidden: false } };
    run(); toast('Элемент восстановлен с прежними настройками');
    return;
  }
  toast('Команда не распознана. Примеры: «Добавь текст: …», «Добавь заголовок: …», «Скрой выбранный элемент», «Верни выбранный элемент».');
}
function replaceCanvasElement(type) {
  const sectionId = selectedCanvasMeta?.sectionId;
  if (!sectionId || !['card', 'button', 'image'].includes(type)) { toast('Выберите элемент внутри секции'); return; }
  const text = String(selectedCanvasMeta.text || selectedCanvasMeta.label || '').trim().slice(0, 180);
  rememberCanvasChange();
  if (selectedCanvasMeta.elementId) {
    const items = [...(state.raw.canvasElements?.[sectionId] || [])];
    const index = items.findIndex(item => item.id === selectedCanvasMeta.elementId);
    if (index < 0) return;
    const previous = items[index];
    const title = String(previous.title || previous.text || text || 'Новый элемент').slice(0, 180);
    const replacement = type === 'image'
      ? { id: previous.id, type, title, alt: previous.alt || text || 'Иллюстрация к секции', src: '' }
      : type === 'button'
        ? { id: previous.id, type, title, text: '', href: previous.href || '#contact' }
        : { id: previous.id, type, title, text: previous.text || text || 'Добавьте описание карточки.' };
    items[index] = replacement;
    saveCanvasElementDefault(sectionId, replacement);
    state.raw.canvasElements = { ...(state.raw.canvasElements || {}), [sectionId]: items };
    pendingCanvasElementId = replacement.id;
    if (type === 'image') pendingCanvasImageTarget = { sectionId, id: replacement.id };
    run();
    if (type === 'image') $('#canvas-element-image-file').click();
    toast(type === 'image' ? 'Элемент заменён. Выберите фото' : 'Элемент заменён');
    return;
  }
  state.raw.canvasEdits = { ...(state.raw.canvasEdits || {}), [selectedCanvasKey]: { ...(state.raw.canvasEdits?.[selectedCanvasKey] || {}), deleted: true } };
  addCanvasElement(type, sectionId, true);
}
function restoreCanvasSnapshot(snapshot, from, to) {
  to.push(canvasSnapshot());
  state.raw = JSON.parse(snapshot);
  from.pop(); refreshCanvasHistory(); run(); buildForm();
}
$('#canvas-text').addEventListener('input', e => canvasPreview({ text: e.target.value }));
$('#canvas-text').addEventListener('change', e => commitCanvasEdit({ text: e.target.value }));
$('#canvas-alt').addEventListener('input', e => canvasPreview({ alt: e.target.value }));
const commitCanvasAlt = () => {
  const value = $('#canvas-alt').value.slice(0, 240);
  const custom = selectedCanvasMeta?.elementId && selectedCanvasMeta?.sectionId
    ? (state.raw.canvasElements?.[selectedCanvasMeta.sectionId] || []).find(item => item.id === selectedCanvasMeta.elementId)?.alt
    : undefined;
  const existing = custom ?? canvasEditForBreakpoint(selectedCanvasKey).alt ?? selectedCanvasMeta?.alt ?? '';
  if (value !== existing) commitCanvasEdit({ alt: value });
};
$('#canvas-alt').addEventListener('change', commitCanvasAlt);
$('#canvas-alt').addEventListener('blur', commitCanvasAlt);
$('#canvas-href').addEventListener('input', e => canvasPreview({ href: safeCanvasHref(e.target.value) }));
const commitCanvasHref = () => {
  if (!selectedCanvasKey) return;
  const custom = selectedCanvasMeta?.elementId && selectedCanvasMeta?.sectionId
    ? (state.raw.canvasElements?.[selectedCanvasMeta.sectionId] || []).find(item => item.id === selectedCanvasMeta.elementId)?.href
    : undefined;
  const existing = custom ?? canvasEditForBreakpoint(selectedCanvasKey).href ?? selectedCanvasMeta?.href ?? '';
  if ($('#canvas-href').value !== existing) commitCanvasEdit({ href: $('#canvas-href').value });
};
$('#canvas-href').addEventListener('change', commitCanvasHref);
$('#canvas-href').addEventListener('blur', commitCanvasHref);
$('#canvas-color').addEventListener('input', e => canvasPreview({ color: e.target.value }));
$('#canvas-color').addEventListener('change', e => commitCanvasEdit({ color: e.target.value }));
$('#canvas-background').addEventListener('input', e => canvasPreview({ background: e.target.value }));
$('#canvas-background').addEventListener('change', e => commitCanvasEdit({ background: e.target.value }));
$('#canvas-size').addEventListener('input', e => { $('#canvas-size-out').value = `${e.target.value} px`; canvasPreview({ fontSize: Number(e.target.value) }); });
$('#canvas-size').addEventListener('change', e => commitCanvasEdit({ fontSize: Number(e.target.value) }));
$('#canvas-opacity').addEventListener('input', e => { $('#canvas-opacity-out').value = `${e.target.value}%`; canvasPreview({ opacity: Number(e.target.value) / 100 }); });
$('#canvas-opacity').addEventListener('change', e => commitCanvasEdit({ opacity: Math.max(0, Math.min(1, Number(e.target.value) / 100)) }));
function canvasDimensionPreview(axis, raw) {
  const parse = value => value === '' ? null : Math.max(0, Number(value));
  let width = parse(axis === 'width' ? raw : $('#canvas-width').value);
  let height = parse(axis === 'height' ? raw : $('#canvas-height').value);
  if ($('#canvas-lock-ratio').checked && canvasAspectRatio > 0) {
    if (axis === 'width' && width !== null) { height = Math.min(1200, Math.round(width / canvasAspectRatio)); $('#canvas-height').value = String(height); }
    if (axis === 'height' && height !== null) { width = Math.min(1600, Math.round(height * canvasAspectRatio)); $('#canvas-width').value = String(width); }
  }
  return { width, height };
}
$('#canvas-width').addEventListener('input', e => canvasPreview(canvasDimensionPreview('width', e.target.value)));
$('#canvas-height').addEventListener('input', e => canvasPreview(canvasDimensionPreview('height', e.target.value)));
$('#canvas-lock-ratio').addEventListener('change', () => {
  const width = Number($('#canvas-width').value), height = Number($('#canvas-height').value);
  canvasAspectRatio = width > 0 && height > 0 ? width / height : 0;
});
$('#canvas-width').addEventListener('change', e => {
  const width = e.target.value === '' ? null : Math.max(0, Math.min(1600, Number(e.target.value)));
  const height = $('#canvas-lock-ratio').checked && canvasAspectRatio > 0 && width !== null ? Math.max(0, Math.min(1200, Math.round(width / canvasAspectRatio))) : ($('#canvas-height').value === '' ? null : Number($('#canvas-height').value));
  if (height !== null && $('#canvas-lock-ratio').checked) $('#canvas-height').value = String(height);
  commitCanvasEdit({ width, ...(height !== null && $('#canvas-lock-ratio').checked ? { height } : {}) });
});
$('#canvas-height').addEventListener('change', e => {
  const height = e.target.value === '' ? null : Math.max(0, Math.min(1200, Number(e.target.value)));
  const width = $('#canvas-lock-ratio').checked && canvasAspectRatio > 0 && height !== null ? Math.max(0, Math.min(1600, Math.round(height * canvasAspectRatio))) : ($('#canvas-width').value === '' ? null : Number($('#canvas-width').value));
  if (width !== null && $('#canvas-lock-ratio').checked) $('#canvas-width').value = String(width);
  commitCanvasEdit({ height, ...(width !== null && $('#canvas-lock-ratio').checked ? { width } : {}) });
});
$('#canvas-rotation').addEventListener('input', e => { $('#canvas-rotation-out').value = `${e.target.value}°`; canvasPreview({ rotation: Number(e.target.value) }); });
$('#canvas-rotation').addEventListener('change', e => commitCanvasEdit({ rotation: Math.max(-45, Math.min(45, Number(e.target.value))) }));
$('#canvas-bring-front').addEventListener('click', () => { const sectionId=state.raw.canvasMoves?.[selectedCanvasKey]?.sectionId; if(!sectionId)return; const values=Object.entries(state.raw.canvasMoves||{}).filter(([,m])=>m.sectionId===sectionId).map(([key])=>Number(state.raw.canvasEdits?.[key]?.zIndex)||0); commitCanvasEdit({zIndex:Math.min(100,Math.max(0,...values)+1)}); });
$('#canvas-send-back').addEventListener('click', () => { const sectionId=state.raw.canvasMoves?.[selectedCanvasKey]?.sectionId; if(!sectionId)return; const values=Object.entries(state.raw.canvasMoves||{}).filter(([,m])=>m.sectionId===sectionId).map(([key])=>Number(state.raw.canvasEdits?.[key]?.zIndex)||0); commitCanvasEdit({zIndex:Math.max(-100,Math.min(0,...values)-1)}); });
$('#canvas-fan-five').addEventListener('click', () => { const sectionId=selectedCanvasMeta?.sectionId || state.raw.canvasMoves?.[selectedCanvasKey]?.sectionId; if(!sectionId){toast('Выберите секцию для веера фотографий');return;} $('#frame').contentWindow?.postMessage({type:'uds-canvas-arrange-fan',sectionId},'*'); });
function canvasOffsetValues(axis, value) {
  const parse = (raw, limit) => Math.max(-limit, Math.min(limit, Number.isFinite(Number(raw)) ? Number(raw) : 0));
  const x = parse(axis === 'x' ? value : $('#canvas-offset-x').value, 1600);
  const y = parse(axis === 'y' ? value : $('#canvas-offset-y').value, 1200);
  return { translateX: x, translateY: y };
}
$('#canvas-offset-x').addEventListener('input', e => canvasPreview(canvasOffsetValues('x', e.target.value)));
$('#canvas-offset-y').addEventListener('input', e => canvasPreview(canvasOffsetValues('y', e.target.value)));
$('#canvas-offset-x').addEventListener('change', e => commitCanvasEdit(canvasOffsetValues('x', e.target.value)));
$('#canvas-offset-y').addEventListener('change', e => commitCanvasEdit(canvasOffsetValues('y', e.target.value)));
$('#canvas-shape').addEventListener('change', e => commitCanvasEdit({ shape: e.target.value }));
$('#canvas-element-style').addEventListener('change', e => commitCanvasEdit({ elementStyle: e.target.value }));
$('#canvas-button-style').addEventListener('change', e => commitCanvasEdit({ buttonStyle: e.target.value }));
$('#canvas-animation').addEventListener('change', e => commitCanvasEdit({ animation: e.target.value }));
$('#canvas-breakpoint').addEventListener('change', e => {
  activeCanvasBreakpoint = e.target.value;
  const widths = { all: '', desktop: '1280', tablet: '768', mobile: '390' };
  const width = widths[activeCanvasBreakpoint];
  $('#frame').style.width = width ? width + 'px' : '100%';
  $('#view-preview').classList.toggle('sized', Boolean(width));
  $('#preview-custom-width').value = '';
  document.querySelectorAll('.sizes button[data-w]').forEach(button => button.setAttribute('aria-pressed', button.dataset.w === width));
  selectTab($('#tab-preview'));
  if (selectedCanvasKey) setTimeout(() => $('#frame').contentWindow?.postMessage({ type: 'uds-canvas-select-key', key: selectedCanvasKey }, '*'), 80);
});
$('#canvas-options-trigger').addEventListener('click', () => { if (!selectedCanvasKey || !arrangeMode) return; canvasInspectorOpen = true; $('#canvas-inspector').hidden = false; $('#canvas-inspector').scrollIntoView({ behavior: 'smooth', block: 'nearest' }); ($('#canvas-text').closest('label').hidden ? $('#canvas-shape') : $('#canvas-text')).focus({ preventScroll: true }); });
$('#canvas-copy-position').addEventListener('click', () => {
  if (!selectedCanvasKey) return;
  const edit = canvasEditForBreakpoint(selectedCanvasKey);
  canvasPositionClipboard = { translateX: Number(edit.translateX || 0), translateY: Number(edit.translateY || 0) };
  $('#canvas-paste-position').disabled = false;
  toast('Положение скопировано');
});
$('#canvas-paste-position').addEventListener('click', () => {
  if (!canvasPositionClipboard || !selectedCanvasKey) return;
  $('#canvas-offset-x').value = String(canvasPositionClipboard.translateX);
  $('#canvas-offset-y').value = String(canvasPositionClipboard.translateY);
  commitCanvasEdit({ ...canvasPositionClipboard });
  toast('Положение применено');
});
$('#canvas-copy-style').addEventListener('click', () => {
  if (!selectedCanvasKey || !selectedCanvasMeta) return;
  const edit = canvasEditForBreakpoint(selectedCanvasKey);
  const align = edit.align || selectedCanvasMeta.align;
  canvasStyleClipboard = {
    color: edit.color || canvasColorHex(selectedCanvasMeta.color, '#202329'),
    background: edit.background || canvasColorHex(selectedCanvasMeta.background, '#ffffff'),
    fontSize: Math.max(12, Math.min(96, Number(edit.fontSize || selectedCanvasMeta.fontSize || 24))),
    ...( ['left', 'center', 'right'].includes(align) ? { align } : {}),
    ...( ['square', 'soft', 'round', 'pill', 'circle'].includes(edit.shape) ? { shape: edit.shape } : {}),
    ...( ['soft', 'outline', 'glass', 'accent', 'quote', 'photo-frame', 'polaroid', 'monochrome', 'warm', 'cinematic'].includes(edit.elementStyle) ? { elementStyle: edit.elementStyle } : {}),
    ...( ['solid', 'outline', 'ghost', 'gradient', 'glass', 'glow'].includes(edit.buttonStyle) ? { buttonStyle: edit.buttonStyle } : {}),
    ...( ['none', 'fade', 'rise', 'float', 'pulse', 'glow', 'tilt'].includes(edit.animation) ? { animation: edit.animation } : {}),
    ...(Number.isFinite(Number(edit.opacity)) ? { opacity: Math.max(0, Math.min(1, Number(edit.opacity))) } : {}),
  };
  $('#canvas-paste-style').disabled = false;
  toast('Стиль скопирован');
});
$('#canvas-paste-style').addEventListener('click', () => {
  if (!canvasStyleClipboard || !selectedCanvasKey) return;
  commitCanvasEdit({ ...canvasStyleClipboard });
  toast('Стиль применён');
});
$('#canvas-reset-edit').addEventListener('click', () => {
  if (!selectedCanvasKey) return;
  rememberCanvasChange();
  const move = state.raw.canvasMoves?.[selectedCanvasKey];
  const original = selectedCanvasMeta?.elementId ? state.raw.canvasElementDefaults?.[selectedCanvasMeta.elementId] : null;
  if (selectedCanvasMeta?.elementId && selectedCanvasMeta?.sectionId && (original || move?.originSectionId)) {
    const fromSection = selectedCanvasMeta.sectionId || move?.sectionId;
    const toSection = original?.sectionId || move?.originSectionId;
    if (fromSection && toSection && fromSection !== toSection) {
      const elements = { ...(state.raw.canvasElements || {}) };
      const current = [...(elements[fromSection] || [])];
      const index = current.findIndex(item => item.id === selectedCanvasMeta.elementId);
      if (index >= 0) {
        const [item] = current.splice(index, 1);
        elements[fromSection] = current;
        const restored = original?.item || item;
        elements[toSection] = [...(elements[toSection] || []).filter(entry => entry.id !== item.id), restored];
        state.raw.canvasElements = elements;
      }
    } else if (original?.item) {
      state.raw.canvasElements = {
        ...(state.raw.canvasElements || {}),
        [toSection]: (state.raw.canvasElements?.[toSection] || []).map(item => item.id === selectedCanvasMeta.elementId ? structuredClone(original.item) : item),
      };
    }
  }
  const edits = { ...state.raw.canvasEdits };
  delete edits[selectedCanvasKey];
  if (Object.keys(edits).length) state.raw.canvasEdits = edits;
  else delete state.raw.canvasEdits;
  const moves = { ...(state.raw.canvasMoves || {}) };
  delete moves[selectedCanvasKey];
  if (Object.keys(moves).length) state.raw.canvasMoves = moves; else delete state.raw.canvasMoves;
  const responsive = { ...(state.raw.canvasResponsiveEdits || {}) };
  for (const range of ['desktop','tablet','mobile']) {
    const bucket = { ...(responsive[range] || {}) };
    delete bucket[selectedCanvasKey];
    if (Object.keys(bucket).length) responsive[range] = bucket; else delete responsive[range];
  }
  if (Object.keys(responsive).length) state.raw.canvasResponsiveEdits = responsive; else delete state.raw.canvasResponsiveEdits;
  run();
  toast('Элемент возвращён к исходному оформлению и положению');
});
$('#canvas-reset-breakpoint').addEventListener('click', () => {
  if (!selectedCanvasKey || activeCanvasBreakpoint === 'all') return;
  rememberCanvasChange();
  const responsive = { ...(state.raw.canvasResponsiveEdits || {}) };
  const bucket = { ...(responsive[activeCanvasBreakpoint] || {}) };
  delete bucket[selectedCanvasKey];
  if (Object.keys(bucket).length) responsive[activeCanvasBreakpoint] = bucket; else delete responsive[activeCanvasBreakpoint];
  if (Object.keys(responsive).length) state.raw.canvasResponsiveEdits = responsive; else delete state.raw.canvasResponsiveEdits;
  run();
  $('#canvas-reset-breakpoint').disabled = true;
  toast('Переопределение экрана сброшено; применены унаследованные настройки');
});
$('#canvas-block-placement').addEventListener('change', e => {
  const blockId = selectedCanvasMeta?.blockId;
  if (!blockId) return;
  rememberCanvasChange();
  state.raw.canvasBlocks = (state.raw.canvasBlocks || []).map(block => block.id === blockId ? { ...block, after: e.target.value } : block);
  pendingCanvasBlockId = blockId;
  run(); buildForm();
});
$('#canvas-inspector-close').addEventListener('click', () => { canvasInspectorOpen = false; $('#canvas-inspector').hidden = true; $('#canvas-options-trigger').hidden = true; $('#canvas-paste-style').disabled = !canvasStyleClipboard; });
$('#canvas-layers').addEventListener('change', e => { selectedCanvasKey = e.target.value; $('#frame').contentWindow?.postMessage({ type: 'uds-canvas-select-key', key: selectedCanvasKey }, '*'); });
$('#canvas-overlap-layers').addEventListener('change', e => { selectedCanvasKey = e.target.value; $('#frame').contentWindow?.postMessage({ type: 'uds-canvas-select-key', key: selectedCanvasKey }, '*'); });
$('#canvas-add').addEventListener('click', () => $('#canvas-menu').showModal());
$('#canvas-replace').addEventListener('click', () => $('#canvas-menu').showModal());
$('#canvas-command-run').addEventListener('click', executeCanvasCommand);
$('#canvas-command').addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); executeCanvasCommand(); } });
$('#canvas-duplicate').addEventListener('click', () => {
  if (selectedCanvasMeta?.elementId && selectedCanvasMeta?.sectionId) {
    const sectionId = selectedCanvasMeta.sectionId;
    const original = (state.raw.canvasElements?.[sectionId] || []).find(item => item.id === selectedCanvasMeta.elementId);
    if (!original) return;
    rememberCanvasChange();
    const id = `element-${Date.now().toString(36)}`;
    const duplicate = { ...structuredClone(original), id };
    saveCanvasElementDefault(sectionId, duplicate);
    state.raw.canvasElements = { ...state.raw.canvasElements, [sectionId]: [...state.raw.canvasElements[sectionId], duplicate] };
    pendingCanvasElementId = id; run(); toast('Элемент продублирован');
  } else if (selectedCanvasMeta?.blockId) {
    const block = (state.raw.canvasBlocks || []).find(item => item.id === selectedCanvasMeta.blockId);
    if (!block) return;
    rememberCanvasChange(); const id = `canvas-${Date.now().toString(36)}`; state.raw.canvasBlocks = [...state.raw.canvasBlocks, { ...structuredClone(block), id }]; pendingCanvasBlockId = id; run(); toast('Блок продублирован');
  } else {
    pendingCanvasDuplicateKey = selectedCanvasKey;
    commitCanvasEdit({ duplicate: true });
  }
});
$('#canvas-delete').addEventListener('click', () => {
  if (selectedCanvasMeta?.elementId && selectedCanvasMeta?.sectionId) {
    const { sectionId, elementId } = selectedCanvasMeta;
    rememberCanvasChange();
    const elements = { ...(state.raw.canvasElements || {}) };
    elements[sectionId] = (elements[sectionId] || []).filter(item => item.id !== elementId);
    if (!elements[sectionId].length) delete elements[sectionId];
    state.raw.canvasElements = elements; selectedCanvasKey = ''; selectedCanvasMeta = null; $('#canvas-inspector').hidden = true; run(); toast('Элемент удалён');
  } else if (selectedCanvasMeta?.blockId) {
    rememberCanvasChange(); state.raw.canvasBlocks = (state.raw.canvasBlocks || []).filter(item => item.id !== selectedCanvasMeta.blockId); selectedCanvasKey = ''; selectedCanvasMeta = null; $('#canvas-inspector').hidden = true; run(); toast('Блок удалён');
  } else commitCanvasEdit({ deleted: true });
});
function canvasAutoAlignment() {
  const rect = selectedCanvasMeta?.rect;
  return !rect || Math.abs(rect.center - rect.viewport / 2) < rect.viewport * .12 ? 'center' : rect.center > rect.viewport / 2 ? 'right' : 'left';
}
$('#canvas-reset-position').addEventListener('click', () => {
  if (!selectedCanvasKey) return;
  $('#canvas-offset-x').value = '0';
  $('#canvas-offset-y').value = '0';
  commitCanvasEdit({ translateX: 0, translateY: 0 });
});
$('#canvas-align').addEventListener('click', () => {
  const align = canvasAutoAlignment();
  commitCanvasEdit({ align, translateX: 0, translateY: 0 }); toast(`Выравнивание: ${align === 'left' ? 'слева' : align === 'right' ? 'справа' : 'по центру'}`);
});
$('#canvas-undo').addEventListener('click', () => { if (canvasUndo.length) restoreCanvasSnapshot(canvasUndo.at(-1), canvasUndo, canvasRedo); });
$('#canvas-redo').addEventListener('click', () => { if (canvasRedo.length) restoreCanvasSnapshot(canvasRedo.at(-1), canvasRedo, canvasUndo); });
function runCanvasShortcut(key, modifier, shift = false) {
  if (!arrangeMode) return;
  if (modifier && key === 'd') { $('#canvas-duplicate').click(); return; }
  if (['arrowleft','arrowright','arrowup','arrowdown'].includes(key) && selectedCanvasKey) {
    const current = state.raw.canvasEdits?.[selectedCanvasKey] || {};
    const step = shift ? 10 : 1;
    const translateX = Math.max(-1600, Math.min(1600, Number(current.translateX || 0) + (key === 'arrowleft' ? -step : key === 'arrowright' ? step : 0)));
    const translateY = Math.max(-1200, Math.min(1200, Number(current.translateY || 0) + (key === 'arrowup' ? -step : key === 'arrowdown' ? step : 0)));
    $('#canvas-offset-x').value = String(translateX);
    $('#canvas-offset-y').value = String(translateY);
    commitCanvasEdit({ translateX, translateY });
    return;
  }
  if (key === 'delete' && selectedCanvasKey) { $('#canvas-delete').click(); return; }
  if (!modifier || !['z', 'y'].includes(key)) return;
  if (key === 'y' || shift) { if (canvasRedo.length) restoreCanvasSnapshot(canvasRedo.at(-1), canvasRedo, canvasUndo); }
  else if (canvasUndo.length) restoreCanvasSnapshot(canvasUndo.at(-1), canvasUndo, canvasRedo);
}
document.addEventListener('keydown', e => {
  if (!arrangeMode || e.target.matches('input,textarea,select,[contenteditable="true"]')) return;
  const key = e.key.toLowerCase();
  const modifier = e.ctrlKey || e.metaKey;
  if (!(modifier && ['d', 'z', 'y'].includes(key)) && !(key === 'delete' && selectedCanvasKey) && !(['arrowleft','arrowright','arrowup','arrowdown'].includes(key) && selectedCanvasKey)) return;
  e.preventDefault();
  runCanvasShortcut(key, modifier, e.shiftKey);
});
$('#canvas-menu').addEventListener('click', e => {
  const action = e.target.closest('[data-canvas-menu]')?.dataset.canvasMenu;
  if (!action) return;
  if (action.startsWith('add-')) {
    const type = action.slice(4);
    if (['card', 'button', 'image'].includes(type)) addCanvasElement(type, selectedCanvasMeta?.sectionId);
    else addCanvasBlock(type);
    return;
  }
  if (action.startsWith('replace-')) { replaceCanvasElement(action.slice(8)); return; }
  if (action.startsWith('tag-')) { commitCanvasEdit({ tag: action.slice(4) }); return; }
  if (action.startsWith('align-')) { commitCanvasEdit({ align: action.slice(6) === 'auto' ? canvasAutoAlignment() : action.slice(6) }); return; }
});
$('#canvas-menu').addEventListener('close', () => { if (selectedCanvasKey) $('#canvas-text').focus({ preventScroll: true }); });
$('#canvas-element-image-file').addEventListener('change', async e => {
  const file = e.target.files?.[0], target = pendingCanvasImageTarget;
  e.target.value = '';
  if (!file || !target) return;
  pendingCanvasImageTarget = null;
  try {
    const optimized = await optimizeImage(file, 1600);
    if (imageDataSize() + optimized.data.length > MAX_IMAGE_DATA) throw new Error('Достигнут лимит хранилища изображений проекта (3,8 МБ).');
    rememberCanvasChange();
    const elements = [...(state.raw.canvasElements?.[target.sectionId] || [])].map(item => item.id === target.id ? { ...item, src: optimized.data, alt: item.alt || file.name.slice(0, 240) } : item);
    state.raw.canvasElements = { ...(state.raw.canvasElements || {}), [target.sectionId]: elements };
    pendingCanvasElementId = target.id; run(); toast('Фото добавлено в секцию');
  } catch (error) { toast(error.message || 'Не удалось добавить изображение'); }
});
$('#frame').addEventListener('load', () => {
  if (arrangeMode && (selectedCanvasKey || pendingCanvasBlockId || pendingCanvasDuplicateKey || pendingCanvasElementId)) setTimeout(() => {
    const message = pendingCanvasBlockId ? { type: 'uds-canvas-select-block', blockId: pendingCanvasBlockId } : pendingCanvasElementId ? { type: 'uds-canvas-select-element', elementId: pendingCanvasElementId } : pendingCanvasDuplicateKey ? { type: 'uds-canvas-select-duplicate', key: pendingCanvasDuplicateKey } : { type: 'uds-canvas-select-key', key: selectedCanvasKey };
    $('#frame').contentWindow?.postMessage(message, '*');
    pendingCanvasBlockId = '';
    pendingCanvasDuplicateKey = '';
    pendingCanvasElementId = '';
  }, 30);
});
window.addEventListener('message', e => {
  const isCanvasFrame = e.source === $('#frame').contentWindow;
  const isVisualPreview = e.source === visualPreviewFrame?.contentWindow;
  if (!isCanvasFrame && !isVisualPreview) return;
  if (e.data?.type === 'uds-canvas-preview-ready') {
    if (isVisualPreview) {
      const scroll = readCanvasFrameScroll();
      e.source.postMessage({ type: 'uds-canvas-restore-scroll', x: scroll.x, y: scroll.y }, '*');
    } else {
      const scroll = pendingCanvasFrameScroll;
      pendingCanvasFrameScroll = null;
      if (scroll) e.source.postMessage({ type: 'uds-canvas-restore-scroll', x: scroll.x, y: scroll.y }, '*');
    }
    return;
  }
  if (!isCanvasFrame) return;
  if (e.data?.type === 'uds-canvas-resize-start') { document.body.classList.add('canvas-resizing'); return; }
  if (e.data?.type === 'uds-canvas-resize-end') { document.body.classList.remove('canvas-resizing'); return; }
  if (e.data?.type === 'uds-canvas-move') {
    const { key, sectionId, x, y, elementId, fromSectionId } = e.data;
    if (!/^u:[\w-]+:\d+$/.test(key || '') || !/^(?:hero|[\w-]{1,64})$/.test(sectionId || '') || !Number.isFinite(x) || !Number.isFinite(y) || x < 0 || x > 100 || y < 0 || y > 100) return;
    rememberCanvasChange();
    if (typeof elementId === 'string' && /^[\w-]{1,64}$/.test(elementId) && /^(?:hero|[\w-]{1,64})$/.test(fromSectionId || '') && fromSectionId !== sectionId) {
      const elements = { ...(state.raw.canvasElements || {}) };
      const source = (elements[fromSectionId] || []).filter(item => item.id !== elementId);
      const moving = (elements[fromSectionId] || []).find(item => item.id === elementId);
      if (moving) {
        const destination = [...(elements[sectionId] || []).filter(item => item.id !== elementId), moving];
        elements[fromSectionId] = source; elements[sectionId] = destination;
        state.raw.canvasElements = elements;
      }
    }
    const previousMove = state.raw.canvasMoves?.[key];
    const originSectionId = previousMove?.originSectionId || (elementId && /^(?:hero|[\w-]{1,64})$/.test(fromSectionId || '') ? fromSectionId : sectionId);
    state.raw.canvasMoves = { ...(state.raw.canvasMoves || {}), [key]: { sectionId, x, y, originSectionId } };
    run(); toast('Элемент перемещён в другой блок'); return;
  }
  if (e.data?.type === 'uds-canvas-fan-error') { toast(e.data.message || 'В этой секции найдено меньше пяти фотографий'); return; }
  if (e.data?.type === 'uds-canvas-fan') {
    const { sectionId, photos } = e.data;
    const placements=canvasFanPlacements(photos); if (!/^(?:hero|[\w-]{1,64})$/.test(sectionId||'') || !placements) return;
    rememberCanvasChange();
    const moves={...(state.raw.canvasMoves||{})}, edits={...(state.raw.canvasEdits||{})};
    placements.forEach(p=>{moves[p.key]={sectionId,x:p.x,y:p.y};edits[p.key]={...(edits[p.key]||{}),rotation:p.rotation,zIndex:p.zIndex,width:Math.min(240,Math.max(120,Math.round((window.innerWidth||1000)*.22)))}});
    state.raw.canvasMoves=moves; state.raw.canvasEdits=edits; run(); toast('Пять фотографий разложены веером'); return;
  }
  if (e.data?.type === 'uds-canvas-scroll') { if (Number.isFinite(e.data.x) && Number.isFinite(e.data.y)) canvasFrameScroll = { x: Math.max(0, e.data.x), y: Math.max(0, e.data.y) }; return; }
  if (e.data?.type === 'uds-canvas-resize') {
    document.body.classList.remove('canvas-resizing');
    const { key, width, height, scrollX, scrollY } = e.data;
    if (!/^u:[\w-]+:\d+$/.test(key || '') || !Number.isFinite(width) || !Number.isFinite(height) || width < 40 || width > 1600 || height < 24 || height > 1200) return;
    const scrollRestore = Number.isFinite(scrollX) && Number.isFinite(scrollY) ? { x: Math.max(0, scrollX), y: Math.max(0, scrollY) } : null;
    if (scrollRestore) canvasFrameScroll = scrollRestore;
    rememberCanvasChange();
    storeCanvasEditPatch(key, { width, height, boxSizing: 'border-box' });
    run();
    if (scrollRestore) pendingCanvasFrameScroll = scrollRestore;
    toast('Размер элемента сохранён'); return;
  }
  if (e.data?.type === 'uds-canvas-position') {
    const { key, translateX, translateY } = e.data;
    if (!/^(?:\d+(?:\.\d+)*|u:[\w-]+:\d+)$/.test(key || '') || !Number.isFinite(translateX) || !Number.isFinite(translateY)) return;
    rememberCanvasChange();
    storeCanvasEditPatch(key, { translateX: Math.max(-1600, Math.min(1600, translateX)), translateY: Math.max(-1200, Math.min(1200, translateY)) });
    run(); toast('Положение элемента сохранено'); return;
  }
  if (e.data?.type === 'uds-canvas-shortcut') {
    const key = String(e.data.key || '').toLowerCase();
    if (!['z', 'y', 'd', 'delete', 'arrowleft', 'arrowright', 'arrowup', 'arrowdown'].includes(key)) return;
    runCanvasShortcut(key, Boolean(e.data.modifier), Boolean(e.data.shift));
    return;
  }
  if (e.data?.type === 'uds-canvas-select') { setCanvasSelection(e.data); return; }
  if (e.data?.type === 'uds-canvas-inline-commit') {
    const { key, text } = e.data;
    if (!/^(?:\d+(?:\.\d+)*|u:[\w-]+:\d+)$/.test(key || '') || typeof text !== 'string' || text.length > 2000) return;
    if (text === (state.raw.canvasEdits?.[key]?.text ?? selectedCanvasMeta?.text)) return;
    rememberCanvasChange();
    state.raw.canvasEdits = { ...(state.raw.canvasEdits || {}), [key]: { ...(state.raw.canvasEdits?.[key] || {}), text } };
    run();
    return;
  }
  if (e.data?.type === 'uds-canvas-layers') {
    const select = $('#canvas-layers'), current = selectedCanvasKey;
    select.replaceChildren(...(e.data.layers || []).map(layer => new Option(layer.label, layer.key, false, layer.key === current)));
    refreshCanvasOverlapLayers();
    return;
  }
  if (e.data?.type === 'uds-canvas-options') {
    if (e.data.key && /^(?:\d+(?:\.\d+)*|u:[\w-]+:\d+)$/.test(e.data.key) && e.data.key !== selectedCanvasKey) $('#frame').contentWindow?.postMessage({ type: 'uds-canvas-select-key', key: e.data.key }, '*');
    canvasInspectorOpen = true; $('#canvas-inspector').hidden = false; $('#canvas-options-trigger').hidden = false;
    return;
  }
  if (e.data?.type === 'uds-canvas-menu') {
    if (!e.data.key) {
      selectedCanvasKey = ''; selectedCanvasMeta = null; $('#canvas-inspector').hidden = true;
      $('#canvas-menu').querySelectorAll('[data-canvas-menu^="tag-"],[data-canvas-menu^="align-"]').forEach(button => { button.disabled = true; });
    }
    if (!$('#canvas-menu').open) $('#canvas-menu').showModal(); return;
  }
  if (e.data?.type !== 'uds-arrange') return;
  const { kind, from, to, order } = e.data;
  if (kind === 'canvas-order') {
    const group = String(e.data.group || ''), keys = e.data.keys;
    if (!/^path:(?:\d+(?:\.\d+)*)?$/.test(group) || !Array.isArray(keys) || keys.length < 2 || keys.length > 100 || keys.some(key => !/^u:[\w-]+:\d+$/.test(key)) || new Set(keys).size !== keys.length) return;
    rememberCanvasChange();
    state.raw.canvasOrder = { ...(state.raw.canvasOrder || {}), [group]: keys };
    run(); toast('Порядок элементов сохранён');
    return;
  }
  if (kind === 'custom-place') {
    const blocks = Array.isArray(state.raw.canvasBlocks) ? [...state.raw.canvasBlocks] : [];
    const sourceIndex = blocks.findIndex(block => block.id === e.data.blockId);
    const target = e.data.targetBlockId ? blocks.find(block => block.id === e.data.targetBlockId) : null;
    if (sourceIndex < 0 || (e.data.targetBlockId && (!target || target.id === e.data.blockId))) return;
    const allowed = new Set(['hero', ...currentSectionOrder(), 'contact']);
    const after = target ? (allowed.has(target.after) ? target.after : 'contact') : e.data.after;
    if (!allowed.has(after)) return;
    rememberCanvasChange();
    const [block] = blocks.splice(sourceIndex, 1);
    block.after = after;
    let insertAt = target ? blocks.findIndex(item => item.id === target.id) + 1 : -1;
    if (insertAt < 0) {
      blocks.forEach((item, index) => { if ((item.after || 'contact') === after) insertAt = index + 1; });
      if (insertAt < 0) insertAt = blocks.length;
    }
    blocks.splice(insertAt, 0, block);
    state.raw.canvasBlocks = blocks;
    pendingCanvasBlockId = block.id;
    run(); buildForm(); toast('Блок перемещён на страницу');
    return;
  }
  if (!Number.isInteger(from) || !Number.isInteger(to)) return;
  if (kind === 'section') {
    if (Array.isArray(order) && order.every(id => typeof id === 'string')) {
      const next = [...order]; next.splice(to, 0, next.splice(from, 1)[0]);
      rememberCanvasChange(); state.raw.sectionOrder = next; run(); buildForm(); toast('Порядок секций сохранён');
    }
  } else if (kind === 'item') reorderLayout('services', from, to);
  else if (kind === 'custom-block') reorderLayout('canvasBlocks', from, to);
});
$('#arrange-toggle')?.addEventListener('click', e => {
  arrangeMode = !arrangeMode;
  if (!arrangeMode) { canvasInspectorOpen = false; $('#canvas-options-trigger').hidden = true; $('#canvas-inspector').hidden = true; }
  e.currentTarget.setAttribute('aria-pressed', String(arrangeMode));
  if (result) $('#frame').srcdoc = previewHtml(result.html);
  toast(arrangeMode ? 'Перетаскивайте текст и изображения в пределах блока. Размер и стиль меняются в панели; ПКМ или долгое нажатие открывает меню.' : 'Режим редактирования на странице выключен');
});

let draggedGalleryIndex = null;
$('#form').addEventListener('dragstart', e => {
  const item = e.target.closest('[data-gallery-item]');
  if (!item) return;
  draggedGalleryIndex = Number(item.dataset.galleryItem);
  item.classList.add('is-dragging');
  if (e.dataTransfer) {
    e.dataTransfer.effectAllowed = 'move';
    e.dataTransfer.setData('text/plain', String(draggedGalleryIndex));
  }
});
$('#form').addEventListener('dragover', e => {
  const item = e.target.closest('[data-gallery-item]');
  if (!item || draggedGalleryIndex === null) return;
  e.preventDefault();
  if (e.dataTransfer) e.dataTransfer.dropEffect = 'move';
  $('#form').querySelectorAll('[data-gallery-item].is-drop-target').forEach(node => node.classList.remove('is-drop-target'));
  if (Number(item.dataset.galleryItem) !== draggedGalleryIndex) item.classList.add('is-drop-target');
});
$('#form').addEventListener('drop', e => {
  const item = e.target.closest('[data-gallery-item]');
  if (!item || draggedGalleryIndex === null) return;
  e.preventDefault();
  const target = Number(item.dataset.galleryItem);
  const from = draggedGalleryIndex;
  draggedGalleryIndex = null;
  reorderGalleryImage(from, target);
});
$('#form').addEventListener('dragend', () => {
  draggedGalleryIndex = null;
  $('#form').querySelectorAll('[data-gallery-item].is-dragging,[data-gallery-item].is-drop-target').forEach(node => node.classList.remove('is-dragging','is-drop-target'));
});
let galleryLightboxIndex = 0;
let galleryLightbox = null;
function closeGalleryLightbox() {
  if (!galleryLightbox) return;
  galleryLightbox.remove();
  galleryLightbox = null;
  document.removeEventListener('keydown', handleGalleryLightboxKey);
}
function renderGalleryLightbox() {
  const gallery = state.raw.gallery || [];
  if (!gallery.length || !galleryLightbox) return closeGalleryLightbox();
  galleryLightboxIndex = (galleryLightboxIndex + gallery.length) % gallery.length;
  const item = gallery[galleryLightboxIndex];
  galleryLightbox.innerHTML = `<div class="gallery-lightbox__panel" role="document">
    <button type="button" class="gallery-lightbox__close" aria-label="Закрыть просмотр">×</button>
    <button type="button" class="gallery-lightbox__prev" aria-label="Предыдущее фото">‹</button>
    <figure><img src="${esc(item.src)}" alt="${esc(item.alt || item.caption || 'Фотография галереи')}"><figcaption>${esc(item.caption || item.alt || '')} <span>${galleryLightboxIndex + 1} / ${gallery.length}</span></figcaption></figure>
    <button type="button" class="gallery-lightbox__next" aria-label="Следующее фото">›</button>
  </div>`;
  galleryLightbox.querySelector('.gallery-lightbox__close').focus();
}
function openGalleryLightbox(index) {
  galleryLightboxIndex = index;
  if (!galleryLightbox) {
    galleryLightbox = document.createElement('div');
    galleryLightbox.className = 'gallery-lightbox';
    galleryLightbox.setAttribute('role', 'dialog');
    galleryLightbox.setAttribute('aria-modal', 'true');
    galleryLightbox.setAttribute('aria-label', 'Просмотр фотографий');
    document.body.append(galleryLightbox);
    galleryLightbox.addEventListener('click', event => {
      if (event.target === galleryLightbox || event.target.closest('.gallery-lightbox__close')) return closeGalleryLightbox();
      if (event.target.closest('.gallery-lightbox__prev')) { galleryLightboxIndex--; renderGalleryLightbox(); }
      if (event.target.closest('.gallery-lightbox__next')) { galleryLightboxIndex++; renderGalleryLightbox(); }
    });
    document.addEventListener('keydown', handleGalleryLightboxKey);
  }
  renderGalleryLightbox();
}
function handleGalleryLightboxKey(event) {
  if (!galleryLightbox) return;
  if (event.key === 'Escape') { event.preventDefault(); closeGalleryLightbox(); }
  else if (event.key === 'ArrowLeft') { event.preventDefault(); galleryLightboxIndex--; renderGalleryLightbox(); }
  else if (event.key === 'ArrowRight') { event.preventDefault(); galleryLightboxIndex++; renderGalleryLightbox(); }
}
$('#form').addEventListener('click', e => {
  const preview = e.target.closest('[data-preview-gallery]');
  if (preview) { openGalleryLightbox(Number(preview.dataset.previewGallery)); return; }
  const primary = e.target.closest('[data-gallery-primary]');
  if (primary) { reorderGalleryImage(Number(primary.dataset.galleryPrimary), 0); toast('Главное фото назначено'); return; }
  const move = e.target.closest('[data-move-gallery]');
  if (move) {
    moveGalleryImage(Number(move.dataset.moveGallery), Number(move.dataset.direction));
    return;
  }
  const b = e.target.closest('[data-remove-image]'); if (!b) return;
  const [kind, index] = b.dataset.removeImage.split(':');
  if (kind === 'hero') state.raw.images = { ...(state.raw.images || {}), hero: '', heroMobile: '', heroAlt: '' };
  else if (kind === 'hero-mobile') state.raw.images = { ...(state.raw.images || {}), heroMobile: '' };
  else if (kind === 'gallery-mobile' || kind === 'service-mobile') { const idx = Number(index); const key = kind === 'gallery-mobile' ? 'gallery' : 'services'; if (state.raw.imageArtDirection?.mobileSources?.[key]) delete state.raw.imageArtDirection.mobileSources[key][idx]; }
  if (kind === 'gallery') {
    const idx = Number(index);
    if (!Array.isArray(state.raw.gallery) || !Number.isInteger(idx) || idx < 0 || idx >= state.raw.gallery.length) return;
    state.raw.gallery.splice(idx, 1);
    removeIndexedEntry(state.raw.imageArtDirection?.gallery, idx);
    removeIndexedEntry(state.raw.imageArtDirection?.mobileSources?.gallery, idx);
  }
  if (kind === 'service') {
    const idx = Number(index);
    const row = state.raw.services[idx];
    if (Array.isArray(row)) { row[3] = ''; row[4] = ''; } else if (row) { row.image = ''; row.alt = ''; }
    const mobileServices = state.raw.imageArtDirection?.mobileSources?.services;
    if (Array.isArray(mobileServices)) delete mobileServices[idx];
    else if (mobileServices && typeof mobileServices === 'object') delete mobileServices[idx];
  }
  buildForm(); run(); toast('Фотография удалена из проекта');
});
$('#view-concept').addEventListener('click', e => {
  if (e.target.closest('[data-open-crop-role]')) {
    const button = e.target.closest('[data-open-crop-role]');
    const role = button.dataset.openCropRole, index = Number(button.dataset.openCropIndex);
    const group = openPhotoGroup();
    if (group) {
      const editor = [...group.querySelectorAll('.crop-editor')].find(item => item.querySelector(`[data-crop="${role}"][data-crop-index="${index}"]`));
      if (editor) { editor.open = true; editor.scrollIntoView({ behavior: 'smooth', block: 'center' }); }
      else group.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
    return;
  }
  if (e.target.closest('[data-open-image-settings]')) {
    const group = openPhotoGroup();
    if (group) group.scrollIntoView({ behavior: 'smooth', block: 'start' });
    return;
  }
  if (e.target.closest('[data-open-image-audit]')) selectTab($('#tab-audit'));
});
function imageDirectorPackage() {
  const brief = state.raw.imageArtDirection?.brief || {};
  const cards = [...document.querySelectorAll('.visual-asset-director .asset-prompt')];
  const additions = [
    brief.subject && 'СЮЖЕТ: '+brief.subject,
    brief.mood && 'НАСТРОЕНИЕ: '+brief.mood,
    brief.mustShow && 'ОБЯЗАТЕЛЬНО ПОКАЗАТЬ: '+brief.mustShow,
    brief.avoid && 'ИЗБЕГАТЬ: '+brief.avoid,
    'Не добавлять неподтверждённые свойства, текст, логотипы и водяные знаки.'
  ].filter(Boolean).join('\n');
  return cards.map(card => card.innerText + '\n' + additions).join('\n\n' + '='.repeat(48) + '\n\n');
}
$('#view-audit').addEventListener('input', e => {
  const field = e.target.closest('[data-image-brief]');
  if (!field) return;
  const root = state.raw.imageArtDirection || (state.raw.imageArtDirection = {});
  root.brief = root.brief || {};
  root.brief[field.dataset.imageBrief] = field.value;
  if (result) result.exported = exportProject(state.raw, result.concept);
  persist();
});
$('#view-audit').addEventListener('click', async e => {
  const generate = e.target.closest('[data-generate-slot]');
  if (generate && result) return openImagePrompt(generate.dataset.generateSlot);
  const shotList = e.target.closest('[data-copy-photo-shotlist]');
  if (shotList) {
    const text = shotList.dataset.copyPhotoShotlist || '';
    try { await navigator.clipboard.writeText(text); toast('План фотосъёмки скопирован'); }
    catch { download('photo-shot-list.txt', text, 'text/plain'); toast('Буфер обмена недоступен — план фотосъёмки скачан в TXT'); }
    return;
  }
  const tasks = e.target.closest('[data-image-tasks]');
  if (tasks && result) {
    const text = imageTaskPackage(result.project, result.concept);
    const file = 'image-tasks-' + (result.project.id || 'project') + '.txt';
    if (tasks.dataset.imageTasks === 'download') download(file, text, 'text/plain');
    else { try { await navigator.clipboard.writeText(text); toast('Задания на изображения скопированы'); } catch { download(file, text, 'text/plain'); } }
    return;
  }
  const directorButton = e.target.closest('[data-image-director]');
  if (directorButton) {
    const text = imageDirectorPackage();
    if (directorButton.dataset.imageDirector === 'download') download('ai-image-director-'+(result.project.id || 'project')+'.txt', text, 'text/plain');
    else { try { await navigator.clipboard.writeText(text); toast('Пакет промтов AI Image Director скопирован'); } catch { download('ai-image-director-'+(result.project.id || 'project')+'.txt', text, 'text/plain'); } }
    return;
  }
});
$('#form').addEventListener('submit', e => e.preventDefault());
function canRefreshEffects() {
  const {effectMode,cardEffect,heroEffect}=state.raw;
  const mode=effectMode || (cardEffect || heroEffect ? 'mixed' : 'auto');
  return mode === 'auto' || (mode === 'mixed' && (!cardEffect || !heroEffect));
}

function renderQuickAction() {
  clearTimeout(timer);
  timer = null;
  run();
  revealQuickActionPreview();
}

$('#preview-quick-actions').addEventListener('click', e => {
  const demoFill = e.target.closest('[data-demo-fill]');
  if (demoFill) {
    const sample = demoFields(state.raw);
    if (!sample) return toast('Укажите нишу проекта, чтобы подобрать подходящие примеры.');
    let added = 0;
    for (const [key, value] of Object.entries(sample)) {
      const stateForField = state.raw.fieldStates?.[key];
      if (stateForField === 'hidden' || stateForField === 'manual') continue;
      const current = state.raw[key];
      const empty = current == null || current === '' || (Array.isArray(current) && current.length === 0);
      if (empty) { state.raw[key] = value; added++; }
    }
    if (!added) return toast('Пустых полей для примера нет. Существующий текст и фотографии сохранены.');
    state.raw.demoContent = true;
    buildForm();
    renderQuickAction();
    toast(`Заполнено пустых полей: ${added}. Перед экспортом проверьте тексты и подтвердите данные.`);
    return;
  }
  const demoAck = e.target.closest('[data-demo-ack]');
  if (demoAck) {
    if (!state.raw.demoContent) return;
    if (!window.confirm('Подтвердите, что демонстрационные контакты, цены, отзывы, статистика и AI-концепты заменены проверенными данными или удалены.')) return;
    state.raw.demoContent = false;
    buildForm();
    renderQuickAction();
    toast('Демо-ограничение снято по вашему подтверждению. Проверьте аудит перед экспортом.');
    return;
  }
  if (e.target.closest('[data-compare-design]')) {
    renderPendingChanges();
    const source = state.raw;
    const before = canvasSnapshot();
    try {
      compareDesigns(source, registry(), variant => {
        if (source !== state.raw || canvasSnapshot() !== before) {
          toast('Проект изменился. Откройте сравнение заново.');
          return;
        }
        rememberCanvasChange();
        state.raw.designVariant = variant;
        selectedCanvasKey = ''; selectedCanvasMeta = null; $('#canvas-inspector').hidden = true;
        run();
        selectTab($('#tab-preview'));
        revealQuickActionPreview();
        toast('Вариант применён. Выбор можно отменить.');
      });
    } catch (error) { toast('Не удалось сравнить варианты: ' + error.message); }
    return;
  }
  const refreshDesign = e.target.closest('[data-refresh-design]');
  if (refreshDesign) {
    state.raw.designVariant = Math.min(1_000_000, Math.max(0, Math.trunc(Number(state.raw.designVariant) || 0)) + 1);
    renderQuickAction();
    toast('Автоматические решения дизайна пересобраны; ручные настройки сохранены');
    return;
  }
  const refreshEffects = e.target.closest('[data-refresh-effects]');
  if (refreshEffects) {
    if (!canRefreshEffects()) return;
    const effects = result?.concept?.visualSystem?.effects;
    if (effects) state.raw.effectsAvoid = { card: effects.card, hero: effects.hero };
    state.raw.effectsSeed = (Number(state.raw.effectsSeed) || 0) + 1;
    renderQuickAction();
    toast('Автоматические эффекты обновлены');
    return;
  }
});
// Сброс цвета перехода к «Авто»: поле удаляется из проекта, цвет снова берётся из палитры.
$('#form').addEventListener('click', e => {
  const b = e.target.closest('[data-transition-reset]'); if (!b) return;
  delete state.raw[b.dataset.transitionReset];
  b.disabled = true;
  const st = $('#form').querySelector(`[data-transition-state="${b.dataset.transitionReset}"]`); if (st) st.textContent = 'авто';
  schedule();
});
$('#view-audit').addEventListener('click', async e => {
  if (e.target.closest('[data-run-ai-design-review]')) {
    const endpoint = ($('#auto-endpoint')?.value || localStorage.getItem('uds:ai-endpoint') || '').trim();
    let target;
    try {
      target = new URL(endpoint, location.href);
      if (!/\/api\/generate-landing\/?$/i.test(target.pathname)) throw new Error('Укажите адрес Worker с путём /api/generate-landing');
    } catch (error) {
      toast(error.message || 'Сначала настройте адрес AI-сервера в автопилоте');
      return;
    }
    aiDesignReviewLoading = true;
    renderAiDesignReview();
    try {
      const response = await fetch(target.toString(), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({
          task: 'design-review',
          designPrompt: activePrompt(loadPromptRegistry(), 'design-director'),
          project: {
            niche: result.project.niche, brand: result.project.brand, title: result.project.title,
            description: result.project.description, cta: result.project.cta,
            targetAudience: result.project.targetAudience, mainOffer: result.project.mainOffer,
            services: (result.project.services || []).slice(0, 12),
            advantages: (result.project.advantages || []).slice(0, 12),
            faqs: (result.project.faqs || []).slice(0, 10),
          },
          analysis: currentAnalysis() || {},
          concept: { designBrief: result.concept.designBrief, designDNA: result.concept.designDNA },
          audit: { errors: result.audit.errors, warnings: result.audit.warnings },
        }),
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(payload.error || 'HTTP ' + response.status);
      if (!payload.review || !Array.isArray(payload.review.recommendations)) throw new Error('Сервер вернул некорректный отчёт');
      aiDesignReview = payload.review;
      toast('AI Design Director завершил проверку');
    } catch (error) {
      aiDesignReview = null;
      toast('AI-аудит не выполнен: ' + error.message);
    } finally {
      aiDesignReviewLoading = false;
      renderAiDesignReview();
    }
    return;
  }
  const applyReview = e.target.closest('[data-apply-ai-review]');
  if (applyReview && aiDesignReview?.recommendations) {
    const item = aiDesignReview.recommendations[Number(applyReview.dataset.applyAiReview)];
    if (!item?.patch) return;
    try {
      const preview = applyApprovedDesignPatch(state.raw, item.patch, Object.keys(item.patch));
      if (!preview.changed) throw new Error('В рекомендации нет поддерживаемых полей');
      load(preview.project, 'Одобренное изменение AI Design Director применено. Проверьте предпросмотр.');
      aiDesignReview = null;
      return;
    } catch (error) { toast('Не удалось применить изменение: ' + error.message); return; }
  }
  if (e.target.closest('[data-run-site-content-qa]')) { renderSiteContentInteractionChecks(); return; }
  if (e.target.closest('[data-run-responsive-a11y]')) { renderResponsiveAccessibilityChecks(); return; }
  if (e.target.closest('[data-run-hero-readability]')) { renderHeroReadabilityChecks(); return; }

  const button = e.target.closest('[data-copy-asset-prompt]');
  if (!button) return;
  try { await navigator.clipboard.writeText(button.dataset.copyAssetPrompt); toast('Промпт скопирован'); }
  catch { download('image-prompt.txt', button.dataset.copyAssetPrompt, 'text/plain'); toast('Буфер обмена недоступен — промпт скачан в TXT'); }
});

const tabs = [...document.querySelectorAll('.tabs [role=tab]')]; // только вкладки результата, не вкладки панели
$('.ws-dock').addEventListener('click', event => {
  const jump = event.target.closest('[data-jump]')?.dataset.jump;
  if (!jump) return;
  const editing = jump === 'editor';
  if (editing) {
    if (document.body.classList.contains('workspace-settings-collapsed')) $('#toggle-settings').click();
    showPanelBlock('editor');
  } else {
    selectTab($('#tab-' + jump));
  }
  const target = editing ? $('.panel-tabs') : jump === 'preview' ? $('#preview-quick-actions') : $('#view-' + jump);
  scrollToWorkspace(target);
});
function scrollToWorkspace(target) {
  const top = window.scrollY + target.getBoundingClientRect().top - $('.top').offsetHeight - 8;
  window.scrollTo({top, behavior: 'instant'});
}
function revealQuickActionPreview() {
  const dock = $('.ws-dock');
  if (!dock.offsetHeight) return;
  const {top} = $('#view-preview').getBoundingClientRect();
  if (dock.getBoundingClientRect().top - top < 128) scrollToWorkspace($('#preview-quick-actions'));
}
function selectTab(tab) {
  $('#preview-quick-actions').hidden = tab.id !== 'tab-preview';
  for (const t of tabs) { const on = t === tab; t.setAttribute('aria-selected', on); t.tabIndex = on ? 0 : -1; $('#' + t.getAttribute('aria-controls')).hidden = !on; }
}
tabs.forEach((t, i) => {
  t.addEventListener('click', () => selectTab(t));
  t.addEventListener('keydown', e => {
    const d = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
    if (d) { const n = tabs[(i + d + tabs.length) % tabs.length]; selectTab(n); n.focus(); }
  });
});
$('#toggle-settings')?.addEventListener('click', () => {
  const collapsed = document.body.classList.toggle('workspace-settings-collapsed');
  $('#toggle-settings').setAttribute('aria-expanded', String(!collapsed));
  $('#toggle-settings').textContent = collapsed ? 'Показать настройки' : 'Скрыть настройки';
});
document.querySelectorAll('.sizes button[data-w]').forEach(b => b.addEventListener('click', () => {
  document.querySelectorAll('.sizes button[data-w]').forEach(x => x.setAttribute('aria-pressed', x === b));
  const w = b.dataset.w; $('#frame').style.width = w ? w + 'px' : '100%'; $('#view-preview').classList.toggle('sized', Boolean(w));
  $('#preview-custom-width').value = '';
  activeCanvasBreakpoint = w === '390' ? 'mobile' : w === '768' ? 'tablet' : w === '1280' ? 'desktop' : 'all';
  $('#canvas-breakpoint').value = activeCanvasBreakpoint;
  if (selectedCanvasKey) setTimeout(() => $('#frame').contentWindow?.postMessage({ type: 'uds-canvas-select-key', key: selectedCanvasKey }, '*'), 80);
  selectTab($('#tab-preview'));
}));
$('#preview-custom-width')?.addEventListener('change', e => {
  const width = Math.max(320, Math.min(1920, Number(e.target.value) || 320));
  e.target.value = String(width);
  $('#frame').style.width = width + 'px';
  $('#view-preview').classList.add('sized');
  activeCanvasBreakpoint = width <= 600 ? 'mobile' : width <= 900 ? 'tablet' : 'desktop';
  $('#canvas-breakpoint').value = activeCanvasBreakpoint;
  document.querySelectorAll('.sizes button[data-w]').forEach(button => button.setAttribute('aria-pressed', 'false'));
  selectTab($('#tab-preview'));
  if (selectedCanvasKey) setTimeout(() => $('#frame').contentWindow?.postMessage({ type: 'uds-canvas-select-key', key: selectedCanvasKey }, '*'), 80);
});

// Preserve the selected CSS viewport on narrow screens.
const previewScale = $('#preview-scale');
function fitPreview() {
  const view = $('#view-preview');
  const frame = $('#frame');
  const width = parseFloat(frame.style.width);
  const css = getComputedStyle(view);
  const available = view.clientWidth - parseFloat(css.paddingLeft) - parseFloat(css.paddingRight);
  if (available <= 0) return;
  const sized = view.classList.contains('sized') && width > 0;
  previewScale.disabled = !sized;
  const scale = sized ? Math.min(1, available / width) : 1;
  frame.style.zoom = sized && previewScale.checked ? String(scale) : '';
  view.classList.toggle('actual-size', sized && !previewScale.checked && scale < 1);
}
previewScale.addEventListener('change', fitPreview);
document.getElementById("canvas-breakpoint").addEventListener('change', fitPreview);
new ResizeObserver(fitPreview).observe($('#view-preview'));
new MutationObserver(fitPreview).observe($('#view-preview'), { attributes: true, attributeFilter: ['class'] });
document.querySelector('.sizes').addEventListener('click', fitPreview);
$('#preview-custom-width').addEventListener('change', fitPreview);

const previewFullscreenButton = $('#preview-fullscreen');
const previewView = $('#view-preview');
function syncPreviewFullscreen() {
  const active = document.fullscreenElement === previewView || previewView?.classList.contains('is-fullscreen-fallback');
  if (!previewFullscreenButton) return;
  previewFullscreenButton.setAttribute('aria-pressed', String(active));
  previewFullscreenButton.setAttribute('aria-label', active ? 'Выйти из полноэкранного режима' : 'Развернуть предпросмотр на весь экран');
  previewFullscreenButton.title = active ? 'Выйти из полноэкранного режима (Esc)' : 'На весь экран';
  previewFullscreenButton.innerHTML = active ? '⤢ <span>Свернуть</span>' : '⛶ <span>На весь экран</span>';
}
function exitPreviewFullscreen() {
  if (previewView?.classList.contains('is-fullscreen-fallback')) {
    previewView.classList.remove('is-fullscreen-fallback');
    document.body.classList.remove('preview-fullscreen-active');
    syncPreviewFullscreen();
    return;
  }
  if (document.fullscreenElement === previewView && document.exitFullscreen) {
    document.exitFullscreen().catch(() => {
      previewView.classList.remove('is-fullscreen-fallback');
      document.body.classList.remove('preview-fullscreen-active');
      syncPreviewFullscreen();
    });
  }
}
previewFullscreenButton?.addEventListener('click', async () => {
  if (!previewView) return;
  const active = document.fullscreenElement === previewView || previewView.classList.contains('is-fullscreen-fallback');
  if (active) { exitPreviewFullscreen(); return; }
  selectTab($('#tab-preview'));
  if (previewView.requestFullscreen) {
    try { await previewView.requestFullscreen(); }
    catch {
      previewView.classList.add('is-fullscreen-fallback');
      document.body.classList.add('preview-fullscreen-active');
    }
  } else {
    previewView.classList.add('is-fullscreen-fallback');
    document.body.classList.add('preview-fullscreen-active');
  }
  syncPreviewFullscreen();
});
document.addEventListener('fullscreenchange', syncPreviewFullscreen);
document.addEventListener('keydown', event => {
  if (event.key === 'Escape' && previewView?.classList.contains('is-fullscreen-fallback')) exitPreviewFullscreen();
});

$('#change-preview')?.addEventListener('click', () => {
  updateChangePreviewButton();
  if ($('#change-preview').disabled) return toast('Сначала внесите изменение в проект — тогда появится сравнение.');
  if (pendingDesignPreview?.projectId === state.raw.id) {
    try {
      const { concept, ...snapshot } = pendingDesignPreview;
      snapshot.afterRaw = exportProject(normalizeProject(snapshot.afterRaw), concept);
      localStorage.setItem(PREVIEW_STORE, JSON.stringify(snapshot));
      storedDesignPreviewAvailable = true;
      storedDesignPreviewProjectId = snapshot.projectId;
    } catch { return toast('Не удалось подготовить сравнение: возможно, в браузере закончилось место. Основной проект не затронут.'); }
  }
  const opened = window.open('preview.html', '_blank');
  if (!opened) toast('Браузер заблокировал новую вкладку. Разрешите всплывающие окна для студии.');
});
window.addEventListener('message', event => {
  if (event.origin !== window.location.origin || event.data?.type !== 'uds:apply-preview' || !event.data.raw) return;
  if (!canReplaceCurrentProject()) return;
  load(event.data.raw, 'Предложенная версия применена в редакторе. Проверьте её перед сохранением или публикацией.');
  window.focus();
});
$('#new').addEventListener('click', () => canReplaceCurrentProject() && load({ ...EMPTY }, 'Новый проект'));
$('#import').addEventListener('click', () => $('#file').click());
$('#file').addEventListener('change', async e => {
  const file = e.target.files[0]; e.target.value = '';
  if (!file) return;
  try {
    let raw;
    try { raw = JSON.parse((await file.text()).replace(/^\uFEFF/, '')); } catch { throw new Error('файл повреждён или не является JSON'); }
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw new Error('ожидался объект проекта');
    if (!looksLikeProject(raw)) throw new Error('в файле нет проекта студии: нет бренда, ниши, заголовка и позиций. Текущий проект не изменён');
    if (!canReplaceCurrentProject()) return;
    load(raw, `Импортирован проект: ${file.name}`);
    if (document.body.classList.contains('dashboard-mode')) openWorkspace('editor');
  } catch (err) { toast(`Не удалось импортировать: ${err.message}`); }
});
$('#export').addEventListener('click', () => {
  renderPendingChanges();
  const exported = { ...result.exported, __udsAnalysis: currentAnalysis() ? { data: currentAnalysis() } : null };
  download(`${result.project.id}.json`, JSON.stringify(exported, null, 2) + '\n', 'application/json');
});
$('#download').addEventListener('click', () => {
  renderPendingChanges();
  download(`${result.project.id}.html`, result.html, 'text/html');
  if (result.audit.ok) toast(exportDepthStatus(result.html));
  else toast(`HTML скачан, но проверка не пройдена: ошибок — ${result.audit.errors.length}. См. вкладку «Проверка».`);
});
$('#prompt').addEventListener('click', async () => {
  const text = buildPrompt(result.project, result.concept);
  try { await navigator.clipboard.writeText(text); toast('Промт с концепцией скопирован в буфер обмена'); }
  catch { download(`${result.project.id}-prompt.txt`, text, 'text/plain'); }
});
$('#save').addEventListener('click', () => {
  renderPendingChanges();
  if (!result.project.brand && !result.project.niche) return toast('Укажите бренд или нишу, чтобы сохранить проект');
  const favorite = state.library.find(item => item.entry.id === result.entry.id)?.favorite === true;
  state.library = [...state.library.filter(l => l.entry.id !== result.entry.id), { raw: result.exported, entry: result.entry, analysis: currentAnalysis(), favorite }];
  run();
  if (persistFailed) return toast(persistBackupFailed ? PERSIST_ERROR : PERSIST_PENDING);
  toast(`«${result.entry.brand}» сохранён в реестр`);
});
$('#view-registry').addEventListener('click', async e => {
  const b = e.target.closest('button'); if (!b) return;
  if (b.dataset.load) { if (!canReplaceCurrentProject()) return; const item = state.library[b.dataset.load]; state.analysis = item.analysis ? { projectId: item.raw.id, data: item.analysis } : null; load(item.raw, 'Проект открыт из реестра'); return; }
  if (b.dataset.del) { state.library.splice(Number(b.dataset.del), 1); run(); return; }
  try {
    if (b.hasAttribute('data-history-save')) {
      const snapshot = await saveProjectVersion({ projectId: result.project.id, raw: result.exported, analysis: currentAnalysis(), label: $('#history-label')?.value || '' });
      if ($('#history-label')) $('#history-label').value = '';
      toast('Версия сохранена: ' + new Date(snapshot.createdAt).toLocaleString('ru-RU'));
      await renderProjectHistory();
      return;
    }
    if (b.dataset.historyCompare) {
      const host = $('#project-history-diff');
      host.innerHTML = '<p class="note">Сравниваем сохранённую версию с текущим проектом…</p>';
      const version = await getProjectVersion(b.dataset.historyCompare);
      if (!version) { host.replaceChildren(); return toast('Версия уже недоступна'); }
      const changes = compareProjectSnapshots(version.raw, state.raw);
      host.innerHTML = '<h4>Сравнение: ' + esc(version.label || 'Сохранённая версия') + ' → текущая</h4>' + (changes.length
        ? '<table><thead><tr><th>Поле</th><th>В версии</th><th>Сейчас</th></tr></thead><tbody>' + changes.map(item => '<tr><td>' + esc(item.field) + '</td><td>' + esc(item.before) + '</td><td>' + esc(item.after) + '</td></tr>').join('') + '</tbody></table>'
        : '<p class="note">В основных полях и количестве материалов отличий нет.</p>');
      const review = version.visualReview;
      if (review?.source === 'ai' && Number.isFinite(review.score) && review.score >= 0 && review.score <= 100) {
        const panel = document.createElement('section');
        const heading = document.createElement('h4');
        heading.textContent = 'AI-оценка сохранённой версии: ' + review.score + '/100';
        panel.append(heading);
        const status = document.createElement('p');
        status.textContent = (review.passed === true ? 'Порог проверки пройден. ' : 'Порог проверки не пройден. ') +
          (review.motionQualityVerified === true ? 'Качество анимации проверено.' : 'Качество анимации не подтверждено.');
        panel.append(status);
        const issues = document.createElement('ul');
        for (const issue of (Array.isArray(review.issues) ? review.issues : []).slice(0,20)) {
          if (!issue || typeof issue.message !== 'string') continue;
          const item = document.createElement('li');
          item.textContent = String(issue.severity || '') + ': ' + issue.message.slice(0,500);
          issues.append(item);
        }
        if (issues.childElementCount) panel.append(issues);
        host.append(panel);
      }
      return;
    }
    if (b.dataset.historyRestore) {
      const version = await getProjectVersion(b.dataset.historyRestore);
      if (!version) return toast('Версия уже недоступна');
      if (!confirm('Восстановить эту версию? Текущая работа сначала будет сохранена отдельным снимком.')) return;
      await saveProjectVersion({ projectId: result.project.id, raw: result.exported, analysis: currentAnalysis(), label: 'Перед восстановлением' });
      load({ ...version.raw, __udsAnalysis: version.analysis ? { data: version.analysis } : null }, 'Версия восстановлена. Текущая работа сохранена в истории.');
      return;
    }
    if (b.dataset.historyDelete) {
      if (!confirm('Удалить сохранённую версию? Это действие нельзя отменить.')) return;
      await deleteProjectVersion(b.dataset.historyDelete);
      $('#project-history-diff').replaceChildren();
      await renderProjectHistory();
      toast('Версия удалена');
    }
  } catch (error) { toast('Ошибка истории версий: ' + (error.message || 'не удалось выполнить действие')); }
});

await restoreEmergencyBackupIfNewer();
// Startup is a read. Never promote an empty fallback to the newest snapshot.
run(false);
buildForm();
renderDashboard();

// Меню «Ещё» в шапке: закрываем после выбора действия и по клику вне меню.
document.querySelector('.top-more')?.addEventListener('click', e => { if (e.target.closest('.top-more__menu button')) e.currentTarget.open = false; });
document.addEventListener('click', e => { const menu = document.querySelector('.top-more[open]'); if (menu && !menu.contains(e.target)) menu.open = false; });
document.addEventListener('keydown', e => { const menu = document.querySelector('.top-more[open]'); if (e.key === 'Escape' && menu) { menu.open = false; menu.querySelector('summary').focus(); } });
// В переносящейся шапке кнопка «Ещё» может стоять у любого края: раскрываем меню туда, где оно помещается.
document.querySelector('.top-more')?.addEventListener('toggle', e => {
  const menu = e.currentTarget.querySelector('.top-more__menu');
  if (!e.currentTarget.open || !menu) return;
  // На узких экранах меню фиксировано под шапкой: ставим его сразу под нижний край шапки.
  if (getComputedStyle(menu).position === 'fixed') { const top = document.querySelector('body>.top'); menu.style.setProperty('--top-more-y', Math.round((top ? top.getBoundingClientRect().bottom : 56) + 6) + 'px'); return; }
  menu.style.left = ''; menu.style.right = '';
  const r = menu.getBoundingClientRect();
  if (r.right > innerWidth - 8) { menu.style.left = 'auto'; menu.style.right = '0'; }
  else if (r.left < 8) { menu.style.left = '0'; menu.style.right = 'auto'; }
});

 // Experimental AI preview is isolated from the editable/publishable project.
 const aiPreviewButton=document.createElement('button');
 aiPreviewButton.type='button';
 aiPreviewButton.textContent='ИИ: индивидуальная композиция (предпросмотр)';
 const aiPipelineToggle=document.createElement('input');
 aiPipelineToggle.type='checkbox';
 const aiPipelineLabel=document.createElement('label');
 aiPipelineLabel.append(aiPipelineToggle,document.createTextNode(' ИИ-команда: креативный директор, UX и UI'));
 const aiAssetOptions=['SVG-графика','Анимации','3D-композиция от ИИ','Сравнить два ИИ-дизайна','Автоматическая коррекция'].map(label=>{
   const input=document.createElement('input');input.type='checkbox';
   const wrapper=document.createElement('label');wrapper.append(input,document.createTextNode(' '+label));
   return {input,wrapper};
 });
 for(const option of aiAssetOptions) option.input.addEventListener('change',()=>{if(option.input.checked)aiPipelineToggle.checked=true;});
 const local3d=document.createElement('label');
 const localToggle=document.createElement('input');
 localToggle.type='checkbox';
 localToggle.id='ai-local-scene';
 const sceneBrief=document.createElement('input');
 sceneBrief.placeholder='Например, синий узел, 5 золотых сфер';
 sceneBrief.setAttribute('aria-label','Описание локальной 3D-сцены');
 sceneBrief.maxLength=500;
 sceneBrief.hidden=true;
 local3d.append(localToggle,' 3D по описанию без дополнительного запроса к ИИ');
 localToggle.onchange=()=>{
   if(localToggle.checked){aiPipelineToggle.checked=true;aiAssetOptions[2].input.checked=false;}
   sceneBrief.hidden=!localToggle.checked;
   updateDesignLimit();
 };
 aiAssetOptions[2].input.addEventListener('change',()=>{
   if(aiAssetOptions[2].input.checked){localToggle.checked=false;sceneBrief.hidden=true;}
 });
 const budgetLabel=document.createElement('label');
 budgetLabel.textContent='Лимит обращений к ИИ за запуск ';
 const limitInput=document.createElement('input');
 limitInput.type='number';
 limitInput.step='1';
 budgetLabel.append(limitInput);
 const budgetNote=document.createElement('small');
 budgetNote.id='ai-design-budget-note';
 limitInput.setAttribute('aria-describedby',budgetNote.id);
 function updateDesignLimit(){
   const pipeline=aiPipelineToggle.checked;
   const compareDesigns=pipeline && aiAssetOptions[3].input.checked;
   const extras=aiAssetOptions.slice(0,3).filter(o=>o.input.checked).length;
   const maximum=pipeline?(compareDesigns?MAXIMUM_DESIGN_OPTIONS.maxCalls:4+extras+(aiAssetOptions[4].input.checked?2:0)):2;
   limitInput.min=String(pipeline?(compareDesigns?6:3):1);
   limitInput.max=String(maximum);
   limitInput.value=String(maximum);
   budgetNote.textContent='От '+limitInput.min+' до '+maximum+'. Лимит одного запуска на Worker, включая повторы. Не ограничивает Neurons или внутренние запросы стороннего сервера.';
 }
 aiPipelineToggle.addEventListener('change',()=>{
   if(!aiPipelineToggle.checked){localToggle.checked=false;sceneBrief.hidden=true;}
   if(!aiPipelineToggle.checked)for(const option of aiAssetOptions)option.input.checked=false;
   updateDesignLimit();
 });
 for(const option of aiAssetOptions)option.input.addEventListener('change',updateDesignLimit);
 updateDesignLimit();
 let designRun=null;
 const cancelDesign=draftButton('Остановить проектирование',()=>designRun?.abort());
 cancelDesign.hidden=true;
 const designUsage=document.createElement('small');
 designUsage.setAttribute('role','status');
 function reportDesignUsage(preview,started){
   const b=preview.budget;
   const known=Number.isInteger(b?.used)&&Number.isInteger(b?.limit);
   const usage=preview.stageUsage||[];
   const totals=usage.map(row=>row?.usage?.totalTokens).filter(n=>Number.isSafeInteger(n)&&n>=0);
   const sum=totals.reduce((total,n)=>total+n,0);
   const tokens=totals.length&&Number.isSafeInteger(sum)?sum:null;
   const partial=known&&totals.length<b.used?' Данные о токенах получены для '+totals.length+' из '+b.used+' обращений.':'';
   const info=known?'Обращений к ИИ: '+b.used+' из '+b.limit+'.':'Сервер не подтвердил расход и лимит.';
   designUsage.textContent=info+(b?.blocked?' Лимит исчерпан.':'')+(tokens!==null?' Учтено токенов: '+tokens+'.':'')+partial;
   logAi({kind:'text',label:'ИИ-композиция',status:preview.source==='ai'?'ok':'error',
     error:preview.source==='ai'?'':[info,designFailureMessage(preview)].filter(Boolean).join(' '),ms:Date.now()-started,tokens,attempts:known?b.used:null});
 }
 const aiPreviewStatus=document.createElement('p');
 aiPreviewStatus.setAttribute('role','status');
 const aiPreviewFrame=document.createElement('iframe');
 aiPreviewFrame.title='Экспериментальная ИИ-композиция';
 aiPreviewFrame.setAttribute('sandbox','');
 aiPreviewFrame.style.cssText='width:100%;height:420px;border:1px solid #888';
 aiPreviewFrame.hidden=true;
 const aiEditPanel=document.createElement('div');
 aiEditPanel.hidden=true;
 const aiSectionSelect=document.createElement('select');
 aiSectionSelect.setAttribute('aria-label','Секция ИИ-композиции');
 const aiMoveUp=document.createElement('button');
 aiMoveUp.type='button'; aiMoveUp.textContent='Секция выше';
 const aiMoveDown=document.createElement('button');
 aiMoveDown.type='button'; aiMoveDown.textContent='Секция ниже';
 const aiStyleFields={};
 for(const [key,label,type,min,max] of [['background','Фон секции','color'],['foreground','Цвет текста','color'],['gap','Интервал','number',8,64],['padding','Отступ','number',16,128]]) {
   const field=document.createElement('label');
   field.textContent=label+' ';
   const input=document.createElement('input');
   input.type=type;
   if(type==='number'){input.min=min;input.max=max;input.step=1;}
   field.append(input); aiEditPanel.append(field); aiStyleFields[key]=input;
 }
 const aiApplyStyle=document.createElement('button');
 aiApplyStyle.type='button'; aiApplyStyle.textContent='Применить оформление секции';
 aiEditPanel.prepend(aiSectionSelect,aiMoveUp,aiMoveDown);
 aiEditPanel.append(aiApplyStyle);
 const aiElementSelect=document.createElement('select');
 aiElementSelect.setAttribute('aria-label','Элемент ИИ-секции');
 aiEditPanel.append(aiElementSelect);
 const aiSectionSpatial=createSpatialControls(document,{scope:'section',onApply:spatial=>applyAiEdit({type:'section-style',sectionId:aiSectionSelect.value,style:{spatial}}),onExport:project=>download('spatial-section.uds-scene.json',project,'application/json')});
 const aiElementSpatial=createSpatialControls(document,{scope:'element',onApply:spatial=>applyAiEdit({type:'element-style',sectionId:aiSectionSelect.value,elementIndex:Number(aiElementSelect.value),style:{spatial}}),onExport:project=>download('spatial-element.uds-scene.json',project,'application/json')});
 const aiTypeFields={};
 for(const [key,label,min,max] of [['fontSize','Шрифт ПК',12,112],['mobileFontSize','Шрифт телефона',12,64],['fontWeight','Насыщенность',100,900]]) {
   const field=document.createElement('label');
   field.textContent=label+' ';
   const input=document.createElement('input');
   input.type='number'; input.min=min; input.max=max; input.step=1;
   field.append(input); aiEditPanel.append(field); aiTypeFields[key]=input;
 }
 const phoneGrid=document.createElement('fieldset');
 const phoneLegend=document.createElement('legend');
 phoneLegend.textContent='Сетка телефона';
 phoneGrid.append(phoneLegend);
 function phoneSelect(label){
   const field=document.createElement('label');
   const select=document.createElement('select');
   select.setAttribute('aria-label',label);
   field.append(label+' ',select);
   phoneGrid.append(field);
   return select;
 }
 const phoneColumns=phoneSelect('Колонки секции на телефоне');
 const phoneSpan=phoneSelect('Ширина элемента на телефоне');
 for(let i=1;i<=4;i++)phoneColumns.add(new Option(String(i),String(i)));
 function syncPhoneSpan(value){
   const count=Number(phoneColumns.value);
   phoneSpan.replaceChildren(new Option('Вся строка',''));
   for(let i=1;i<=count;i++)phoneSpan.add(new Option(String(i),String(i)));
   phoneSpan.value=value?String(Math.min(value,count)):'';
 }
 phoneColumns.onchange=()=>syncPhoneSpan(phoneSpan.value);
 const applyPhone=document.createElement('button');
 applyPhone.type='button';
 applyPhone.textContent='Применить сетку телефона';
 applyPhone.onclick=()=>applyAiEdit({type:'phone-grid',sectionId:aiSectionSelect.value,
   elementIndex:Number(aiElementSelect.value),columns:Number(phoneColumns.value),
   span:phoneSpan.value?Number(phoneSpan.value):null});
 const gridHint=document.createElement('small');
 gridHint.textContent='При сужении сетки более широкие элементы займут всю строку. Раскладка компьютера сохранится.';
 phoneGrid.append(gridHint,applyPhone);
 aiEditPanel.append(phoneGrid);
 const aiPlacementFields={};
 for(const [key,label,max] of [['column','Колонка',12],['span','Ширина',12],['row','Строка',16],['mobileOrder','Порядок на телефоне',16]]) {
   const field=document.createElement('label');
   field.textContent=label+' ';
   const input=document.createElement('input');
   input.type='number'; input.min=1; input.max=max; input.step=1;
   field.append(input); aiEditPanel.append(field); aiPlacementFields[key]=input;
 }
 const aiApplyPlacement=document.createElement('button');
 aiApplyPlacement.type='button'; aiApplyPlacement.textContent='Применить расположение';
 aiApplyPlacement.addEventListener('click',()=>{
   const placement=Object.fromEntries(Object.entries(aiPlacementFields).map(([key,input])=>[key,input.valueAsNumber]));
   applyAiEdit({type:'element-placement',sectionId:aiSectionSelect.value,elementIndex:Number(aiElementSelect.value),swapMobile:true,...placement});
 });
 const mobileHint=document.createElement('small');
 mobileHint.textContent='Если номер на телефоне занят, элементы поменяются местами только в мобильной версии.';
 aiEditPanel.append(mobileHint,aiApplyPlacement);
 function syncAiElementFields(){
   const element=selectedElement();
   fillCopy(element);
   aiElementSpatial.sync(element?.role,element?.style?.spatial,aiDraft?.composition.sections.find(s=>s.id===aiSectionSelect.value)?.style.background);
   for(const [key,input] of Object.entries(aiTypeFields)) input.value=element?.style?.[key]??'';
   const grid=aiDraft?.composition.sections.find(s=>s.id===aiSectionSelect.value)?.style;
   phoneColumns.value=String(grid?.mobileColumns??1);
   syncPhoneSpan(element?.style?.mobileSpan);
   aiPlacementFields.column.max=aiPlacementFields.span.max=grid?.columns??12;
   for(const [key,input] of Object.entries(aiPlacementFields)) input.value=element?.[key]??'';
 }
 function refreshAiElements(){
   const elements=aiDraft?.composition.sections.find(s=>s.id===aiSectionSelect.value)?.elements || [];
   aiElementSelect.replaceChildren(...elements.map((e,i)=>new Option((roleNames[e.role] || e.role)+' · '+e.contentKey,String(i))));
   syncAiElementFields();
 }
 function changeSelection(select, refresh) {
   const requested = select.value;
   if (dirtyCopy) {
     select.value = select.dataset.applied;
     if (!applyContent()) return;
     select.value = requested;
   }
   refresh();
 }
 aiElementSelect.addEventListener('change',()=>changeSelection(aiElementSelect,syncAiElementFields));
 const aiApplyType=document.createElement('button');
 aiApplyType.type='button'; aiApplyType.textContent='Применить типографику';
 aiApplyType.addEventListener('click',()=>{
   const style=Object.fromEntries(Object.entries(aiTypeFields).filter(([,input])=>input.value!=='').map(([key,input])=>[key,input.valueAsNumber]));
   applyAiEdit({type:'element-style',sectionId:aiSectionSelect.value,elementIndex:Number(aiElementSelect.value),style});
 });
 aiEditPanel.append(aiApplyType);
 function syncAiStyleFields(){
   const style=aiDraft?.composition.sections.find(s=>s.id===aiSectionSelect.value)?.style || {};
   aiSectionSpatial.sync('section',style.spatial,style.background);
   for(const [key,value] of Object.entries({background:'#ffffff',foreground:'#111111',gap:24,padding:48})) aiStyleFields[key].value=style[key]??value;
 }
 aiSectionSelect.addEventListener('change',()=>changeSelection(aiSectionSelect,()=>{syncAiStyleFields();refreshAiElements();}));
 aiApplyStyle.addEventListener('click',()=>{
   const style=Object.fromEntries(Object.entries(aiStyleFields).map(([key,input])=>[key,input.type==='number'?input.valueAsNumber:input.value]));
   applyAiEdit({type:'section-style',sectionId:aiSectionSelect.value,style});
 });
 let aiDraft=null;
 let primaryEditorDraft=null, primaryEditorSnapshot=null;
 const roleNames = {heading:'Заголовок', text:'Текст', metric:'Показатель', image:'Описание изображения', action:'Текст кнопки', list:'Список по строкам'};
 const draftHistory = createDraftHistory();
 document.addEventListener('uds-project-changed', () => {
   designRun?.abort('project-changed');
   ++previewRevision;
   ++restoreRequest;
   ++versionRequest;
   aiVersionSelect.replaceChildren(new Option('Последняя сохранённая',''));
   designUsage.textContent='';
   setAiChoices([]);
   aiDraft = null;
   primaryEditorDraft=primaryEditorSnapshot=null;
   dirtyCopy = false;
   draftHistory.clear();
   aiEditPanel.hidden = aiPreviewFrame.hidden = true;
   aiPreviewFrame.removeAttribute('srcdoc');
   aiPreviewStatus.textContent = '';
 });
 aiEditPanel.className = 'ai-draft';
 const controls = document.createElement('div');
 controls.className = 'draft-history';
 function draftButton(text, handler) {
   const button = document.createElement('button');
   button.type = 'button';
   button.textContent = text;
   button.onclick = handler;
   return button;
 }
 const back = draftButton('Отменить правку', () => stepDraft(false));
 const forward = draftButton('Повторить правку', () => stepDraft(true));
 const jump = draftButton('К макету ↓', () => aiPreviewFrame.scrollIntoView({block:'center'}));
 controls.append(back,forward,jump);
 aiEditPanel.prepend(controls);
 const copyPanel = document.createElement('div');
 copyPanel.className = 'draft-copy';
 const copyLabel = document.createElement('label');
 const copyTitle = document.createElement('span');
 const copyInput = document.createElement('textarea');
 copyInput.rows = 3;
 copyInput.maxLength = 12000;
 copyLabel.append(copyTitle,copyInput);
 const linkLabel = document.createElement('label');
 linkLabel.textContent = 'Адрес ссылки';
 const linkInput = document.createElement('input');
 linkInput.type = 'text';
 linkInput.inputMode = 'url';
 linkLabel.append(linkInput);
 const copyHint = document.createElement('small');
 copyHint.setAttribute('role','status');
 let dirtyCopy = false;
 for (const input of [copyInput,linkInput]) input.oninput = () => {
   resetDirections();
   dirtyCopy = true;
   copyHint.textContent = 'При смене элемента текст применится к макету.';
 };
 const applyCopy = draftButton('Применить текст', applyContent);
 function applyContent() {
   if (!currentDraft(aiDraft)) return;
   try {
     const next = changeContent(aiDraft,selectedElement(),copyInput.value,linkInput.value);
     commitDraft(next);
     copyHint.textContent = aiDraft===primaryEditorDraft?'Текст обновлён в основном проекте':'Текст обновлён в макете';
     return true;
   } catch (error) {
     copyHint.textContent = error.message;
     copyInput.focus();
     return false;
   }
 }
 copyPanel.append(copyLabel,linkLabel,applyCopy,copyHint);
 aiElementSelect.after(copyPanel);
 const componentPanel=document.createElement('div');
 const componentIntent=document.createElement('input');
 componentIntent.placeholder='Например: объёмный заголовок';
 componentIntent.setAttribute('aria-label','Пожелания к дизайну элемента');
 const componentStatus=document.createElement('small');
 componentStatus.setAttribute('role','status');
 const componentOptions=document.createElement('div');
 let componentSession=null,componentRun=0;
 function clearComponent(){
   componentRun++;
   componentSession?.cancel();
   componentOptions.replaceChildren();
   componentStatus.textContent='';
   componentGenerate.disabled=false;
 }
 const componentGenerate=draftButton('AI-дизайн элемента',async()=>{
   if(!currentDraft(aiDraft)||!selectedElement()||designRun)return;
   if(dirtyCopy&&!applyContent())return;
   clearComponent();
   const run=componentRun, draft=aiDraft, sectionId=aiSectionSelect.value,index=Number(aiElementSelect.value);
   componentGenerate.disabled=true;
   componentStatus.textContent='Генерация и проверка вариантов…';
   try{
     const {createComponentSession}=await import('./ai-component-session.js');
     const {reviewComponentVariants}=await import('./ai-component-quality.js');
     if(run!==componentRun||!currentDraft(draft))return;
     componentSession=createComponentSession({
       getDraft:()=>currentDraft(aiDraft)?aiDraft:null,
       applyDraft:next=>commitDraft(next),
       review:reviewComponentVariants,
       request:async(prompt,{signal})=>{
         const endpoint=($('#auto-endpoint')?.value||getDefaultAiEndpoint()).trim();
         const response=await fetch(endpoint,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({task:'ai-component-variants',prompt}),signal});
         if(!response.ok)throw new Error('AI request failed');
         return response.json();
       }
     });
     const session=componentSession;
     const output=await session.generate(sectionId,index,componentIntent.value);
     if(run!==componentRun||!currentDraft(draft))return;
     componentStatus.textContent=output.variants.length?'Выберите вариант оформления':'Подходящие варианты не получены.';
     output.variants.forEach((composition,i)=>{
       const button=draftButton('Применить вариант '+(i+1),()=>{
         if(run!==componentRun||!currentDraft(draft)||aiSectionSelect.value!==sectionId||Number(aiElementSelect.value)!==index)return;
         if(session.apply(i))clearComponent();
       });
       const preview=draftButton('Посмотреть вариант '+(i+1),()=>{
         if(run===componentRun&&currentDraft(draft))showAiPreview(renderDraft({...draft,composition}),{...draft,composition});
       });
       componentOptions.append(preview,button);
     });
   }catch{if(run===componentRun)componentStatus.textContent='Не удалось получить варианты.';}
   finally{if(run===componentRun)componentGenerate.disabled=false;}
 });
 const componentCancel=draftButton('Отмена AI-дизайна',()=>{
   clearComponent();
   if(currentDraft(aiDraft))showAiPreview(renderDraft(aiDraft));
 });
 componentPanel.append(componentIntent,componentGenerate,componentCancel,componentStatus,componentOptions);
 copyPanel.after(componentPanel);
 for(const select of [aiSectionSelect,aiElementSelect])select.addEventListener('change',()=>{
   clearComponent();
   if(currentDraft(aiDraft))showAiPreview(renderDraft(aiDraft));
 });
 document.addEventListener('uds-project-changed',clearComponent);

 function selectedElement() {
   return aiDraft?.composition.sections.find(s => s.id === aiSectionSelect.value)?.elements[Number(aiElementSelect.value)];
 }
 function fillCopy(element) {
   dirtyCopy = false;
   aiElementSelect.dataset.applied = aiElementSelect.value;
   aiSectionSelect.dataset.applied = aiSectionSelect.value;
   copyPanel.hidden = !element;
   if (!element) return;
   const value = aiDraft.content[element.contentKey];
   copyTitle.textContent = roleNames[element.role];
   copyInput.value = element.role === 'image' ? value.alt || '' : element.role === 'action' ? value.label : Array.isArray(value) ? value.join('\n') : value;
   linkLabel.hidden = element.role !== 'action';
   linkInput.value = value?.href || '';
   const uses = aiDraft.composition.sections.flatMap(s=>s.elements).filter(e=>e.contentKey===element.contentKey).length;
   copyHint.textContent = uses > 1 ? 'Изменятся все вхождения в макете (' + uses + ')' : '';
 }
 function updateHistory() {
   back.disabled = !draftHistory.canUndo;
   forward.disabled = !draftHistory.canRedo;
 }
 function commitDraft(next, {record=true, issues=null}={}) {
   const rendered = renderDraft(next);
   const primary=aiDraft===primaryEditorDraft && aiDraft!==null;
   const updatedRaw=primary?preparePrimaryEdit(state.raw,primaryEditorSnapshot,next):null;
   if (record) draftHistory.record(aiDraft);
   const id = aiSectionSelect.value;
   const index = aiElementSelect.value;
   resetDirections();
   aiDraft = next;
   if(primary){
     state.raw=updatedRaw;
     primaryEditorDraft=next;
     primaryEditorSnapshot=updatedRaw.aiPrimaryDraft;
     buildForm();
     run();
     flushScheduledPersist();
   }
   showAiPreview(rendered);
   refreshAiSectionSelect(id);
   aiElementSelect.value = [...aiElementSelect.options].some(o=>o.value===index)?index:'0';
   syncAiElementFields();
   updateHistory();
   if (issues) resetVisual();
   if (issues) showReview(next,issues);
   else void reviewDraft();
   aiPreviewStatus.textContent = primary?'AI-композиция обновлена в основном проекте.':'Композиция обновлена. Основной проект не изменён.';
 }
 function stepDraft(redo) {
   if (!currentDraft(aiDraft)) return;
   const next = draftHistory.step(aiDraft,redo);
   if (next !== aiDraft) {
     try{commitDraft(next,{record:false});}catch(error){draftHistory.step(next,!redo);aiPreviewStatus.textContent=error.message;updateHistory();}
   }
 }

 let previewRevision=0;
 function showAiPreview(rendered,draft=aiDraft) {
   if(draft&&draft===primaryEditorDraft&&result.primary?.status==='ready'){
     ++previewRevision;
     aiPreviewFrame.setAttribute('sandbox','allow-scripts');
     aiPreviewFrame.srcdoc=result.html;
     return;
   }
   // Keep the static renderer for layout inspection; the visible isolated iframe
   // gets the same fixed WebGL player as the visitor's HTML export.
   if(draft?.assets?.spatial?.scene){
     try{rendered=renderDraft(draft,{interactive:true});}catch{/* retain SVG */}
   }
   const revision=++previewRevision;
   const wrap=body=>'<!doctype html><html lang="ru"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><style>body{margin:0}'+rendered.css+'</style>'+body+'</html>';
   aiPreviewFrame.setAttribute('sandbox',rendered.html.includes('data-uds-autoplay')?'allow-scripts':'');
   aiPreviewFrame.srcdoc=wrap(rendered.html);
   if(!rendered.html.includes('data-ai-transition-geometry='))return;
   import('../src/engine/ai-transition-player.js').then(({appendTransitionPlayer})=>{
     if(revision!==previewRevision||!aiPreviewFrame.isConnected)return;
     aiPreviewFrame.setAttribute('sandbox','allow-scripts');
     aiPreviewFrame.srcdoc=wrap(appendTransitionPlayer(rendered.html));
   }).catch(()=>{ /* Keep the static gradient preview. */ });
 }
 const choices = document.createElement('section');
 choices.className = 'ai-directions';
 choices.setAttribute('aria-label','AI Design Director');
 const directionStatus = document.createElement('p');
 directionStatus.setAttribute('role','status');
 const cards = document.createElement('div');
 let aiChoices=[];
 const compareGenerated=draftButton('Сравнить макеты ИИ',()=>compareLayouts(aiChoices));
 function setAiChoices(options){
   aiChoices=options;
   compareGenerated.hidden=options.length<2;
   resetDirections();
 }
 setAiChoices([]);
 const compare = draftButton('Сравнить 10 вариантов дизайна',()=>compareLayouts());
 async function compareLayouts(generated=null,initial=false){
   if(compare.disabled)return;
   if (dirtyCopy && !applyContent()) return;
   let draft = aiDraft;
   if (!currentDraft(draft)) return;
   cards.replaceChildren();
   compare.disabled = compareGenerated.disabled = aiPreviewButton.disabled = true;
   directionStatus.textContent = 'Проверяем варианты на экранах от 320 до 1440 px…';
   try {
     const options = generated || directions(draft.composition, result.project.niche);
     const active = () => currentDraft(draft) && !dirtyCopy;
     const ranked = await compareDirections(draft, options, active);
     if (!active() || !ranked.length) return;
     const best=ranked[0];
     if(initial && !best.broken && !best.hidden && !best.sparse &&
        (best.option!==options[0] || best.before>best.issues.length)){
       commitDraft(best.candidate,{issues:best.issues});
       draft=aiDraft;
       aiPreviewStatus.textContent='По результатам проверки выбран '+best.option.name+'. Можно отменить или выбрать другой.';
     }
     for (const [index,entry] of ranked.entries()) {
       const {option,candidate,issues,before,views,broken,hidden,sparse,actions} = entry;
       const card = document.createElement('article');
       const summary = document.createElement('small');
       const rows = candidate.composition.sections.reduce((n,s) => n + new Set(s.elements.map(e=>e.row)).size,0);
       summary.textContent = 'Рядов в сетке: ' + rows + ' · Замечаний: ' + issues.length;
       if(generated)summary.textContent+=' · Структура: '+option.score+'/100. '+(option.concept||'');
       const title = document.createElement('strong');
       title.textContent = (index+1) + '. ' + option.name;
       if (!index && !broken && !hidden && !sparse) title.textContent += ' · Рекомендуем';
       const note = document.createElement('small');
       note.textContent = 'Первый экран · заголовок виден на ' + (2-hidden) + ' из 2, ссылка на ' + actions + ' из 2.';
       if (sparse) note.textContent += ' Мало видимых деталей на экране.';
       if (before > issues.length) note.textContent += ' После коррекции замечаний стало меньше: ' + before + ' → ' + issues.length + '.';
       const crop = document.createElement('div');
       if (views.every(v=>v.shot)) {
         const [mobile,desktop] = views.map(v=>v.shot.canvas);
         for (const canvas of [desktop,mobile]) {
           canvas.setAttribute('role','img');
           canvas.setAttribute('aria-label',option.name + ' · ' + canvas.width + ' × ' + canvas.height);
         }
         const toggle = draftButton('Показать на телефоне', () => {
           const phone = crop.firstChild === desktop;
           crop.replaceChildren(phone ? mobile : desktop);
           toggle.textContent = phone ? 'Показать на компьютере' : 'Показать на телефоне';
         });
         crop.replaceChildren(desktop);
         card.append(title,crop,toggle);
       } else {
         const {html,css} = renderDraft(candidate);
         const preview = document.createElement('iframe');
         preview.title = option.name + ' · миниатюра';
         preview.tabIndex = -1;
         preview.setAttribute('sandbox','');
         preview.srcdoc = '<!doctype html><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src \'none\'; img-src data:; style-src \'unsafe-inline\'"><style>body{margin:0}'+css+'*{animation:none!important}</style>'+html;
         crop.append(preview);
         card.append(title,crop);
       }
       const select = draftButton('Применить · ' + option.name, () => {
         if (!currentDraft(draft) || dirtyCopy) return;
         commitDraft(candidate, {issues});
         (generated?compareGenerated:compare).focus();
       });
       card.append(summary,note);
       if (issues.length) {
         const details = document.createElement('details');
         const caption = document.createElement('summary');
         caption.textContent = 'Что проверить';
         details.append(caption);
         for (const issue of issues) {
           const item = document.createElement('p');
           item.textContent = [issue.width + ' px',issue.sectionId,issue.message].filter(Boolean).join(' · ');
           details.append(item);
         }
         card.append(details);
       }
       card.append(select);
       cards.append(card);
     }
     directionStatus.textContent = options[0].profile + (ranked[0].pixels ? ' · Снимки 390 и 1280 px.' : ' · Сравнение без анализа пикселей.') + ' Сначала учитываем переполнение и размер ссылок, затем видимость заголовка, замечания и наполнение первого экрана. Проверено на ' + widths.join(', ') + ' px. Внешние фото в миниатюрах отключены.';
   } catch {
     if (currentDraft(draft)) directionStatus.textContent = 'Не удалось сравнить все варианты. Попробуйте ещё раз.';
   } finally {
     compare.disabled = compareGenerated.disabled = false;
     aiPreviewButton.disabled = !!designRun;
   }
 }
 function resetDirections() {
   cards.replaceChildren();
   directionStatus.textContent = '';
 }
 choices.append(compareGenerated,compare,directionStatus,cards);
 controls.after(choices);
 const layoutSummary = document.createElement('p');
 layoutSummary.setAttribute('role','status');
 const findings = document.createElement('ul');
 const repair = document.createElement('button');
 const undoRepair = document.createElement('button');
 repair.type = undoRepair.type = 'button';
 repair.textContent = 'Исправить типографику';
 undoRepair.textContent = 'Отменить исправление';
 const reviewPanel = document.createElement('section');
 reviewPanel.className = 'ai-layout-review';
 reviewPanel.append(layoutSummary, findings, repair, undoRepair);
 aiEditPanel.append(reviewPanel);
 let repairVersion = null;
 const currentDraft = draft => draft === aiDraft && draft?.projectId === result.project.id;

 let visualRun=null;
 const visualStatus=document.createElement('p');
 visualStatus.id='visual-review-status';
 visualStatus.setAttribute('role','status');
 const visualNotice=document.createElement('p');
 const visualList=document.createElement('ul');
 const visualButton=draftButton('Оценить экраны и исправить типографику',runVisualReview);
 const visualStop=draftButton('Остановить оценку',()=>{
   resetVisual();
   visualStatus.textContent='Оценка остановлена. Черновик не изменён.';
 });
 visualStop.hidden=true;
 const scopeLabel=document.createElement('label');
 const sectionOnly=document.createElement('input');
 sectionOnly.type='checkbox';
 scopeLabel.append(sectionOnly,' Проверить и исправить только выбранную секцию');
 sectionOnly.addEventListener('change',resetVisual);
 aiSectionSelect.addEventListener('change',resetVisual);
 reviewPanel.append(scopeLabel,visualNotice,visualButton,visualStop,visualStatus,visualList);
 function visualEndpoint(){
   const endpoint=($('#auto-endpoint')?.value||getDefaultAiEndpoint()).trim();
   try{
     const url=new URL(endpoint);
     if(url.protocol==='https:'&&!url.username&&!url.password&&url.pathname==='/api/generate-landing')return url.origin+'/api/visual-review';
   }catch{}
   return '';
 }
 function refreshNotice(){
   const url=visualEndpoint();
   visualNotice.dataset.endpoint=url;
   visualNotice.textContent=url?'По кнопке на '+new URL(url).host+' отправятся изображения '+(sectionOnly.checked?'начала выбранной секции':'первого экрана черновика')+' (1280 и 390 px), включая видимый текст и встроенные фото. До двух запросов к ИИ. Внешние фото и анимация не оцениваются.':'Для оценки нужен HTTPS-адрес Worker с /api/generate-landing.';
   visualButton.disabled=!url||!!visualRun;
 }
 function resetVisual(){
   visualRun?.abort();
   visualRun=null;
   visualStop.hidden=true;
   visualStatus.textContent='';
   visualList.replaceChildren();
   refreshNotice();
 }
 $('#auto-endpoint')?.addEventListener('input',resetVisual);
 refreshNotice();
 async function runVisualReview(){
   if(visualRun||dirtyCopy&&!applyContent())return;
   const draft=aiDraft,url=visualEndpoint();
   if(!url||!currentDraft(draft))return;
   if(visualNotice.dataset.endpoint!==url){refreshNotice();return;}
   const run=visualRun=new AbortController();
   const sectionId=sectionOnly.checked?aiSectionSelect.value:undefined;
   if(sectionOnly.checked&&!sectionId){resetVisual();return;}
   const scope=sectionId?'Выбранная секция':'Первый экран';
   const active=()=>(!sectionId||aiSectionSelect.value===sectionId)&&visualRun===run&&currentDraft(draft)&&!dirtyCopy&&visualEndpoint()===url;
   visualButton.disabled=true;
   visualStop.hidden=false;
   visualList.replaceChildren();
   visualStatus.textContent=scope+' · Проверяем на компьютере и телефоне…';
   const timer=setTimeout(()=>run.abort(),120000);
   try{
     const {checkAndRepair}=await import('./visual-review.js');
     const {before,after,candidate,failed}=await checkAndRepair(draft,url,active,run.signal,()=>{
       if(active())visualStatus.textContent='Сравниваем исправленный вариант с исходным…';
     },sectionId);
     if(!active()||run.signal.aborted)return;
     const review=candidate?after.review:before.review;
     if(candidate){
       repairVersion=candidate;
       commitDraft(candidate,{issues:after.issues});
     }
     visualStatus.textContent=scope+' · '+before.review.score+'/95'+(after?' → '+after.review.score+'/95':'')+
       (candidate?' · Типографика исправлена.':failed?' · Повторная оценка недоступна. Сохранён исходный вариант.':' · Черновик не изменён.');
     for(const issue of review.issues){
       const item=document.createElement('li');
       item.textContent=issue.message;
       visualList.append(item);
     }
   }catch{
     if(active())visualStatus.textContent='Не удалось оценить экраны. Черновик не изменён.';
   }finally{
     clearTimeout(timer);
     if(visualRun===run){
       if(!active()||run.signal.aborted)visualStatus.textContent='Оценка остановлена. Результат не применён.';
       visualRun=null;
       visualStop.hidden=true;
       refreshNotice();
     }
   }
 }

 async function reviewDraft() {
   resetVisual();
   resetDirections();
   const draft = aiDraft;
   repairVersion = null;
   repair.hidden = undoRepair.hidden = true;
   findings.replaceChildren();
   layoutSummary.textContent = 'Проверяем вёрстку…';
   try {
     const issues = await inspectLayout(draft);
     if (currentDraft(draft)) showReview(draft, issues);
   } catch {
     if (currentDraft(draft)) layoutSummary.textContent = 'Проверка вёрстки недоступна.';
   }
 }

 const layoutReviews = new WeakMap();
 function showReview(draft, issues) {
   layoutReviews.set(draft, {method:'browser-layout', widths:[...widths], issueCount:issues.length,
     issues:issues.slice(0,100).map(issue=>({width:issue.width,code:String(issue.code || '').slice(0,80),message:String(issue.message || '').slice(0,500)}))});
   const sizes = widths.join(', ') + ' px';
   layoutSummary.textContent = 'Вёрстка · ' + sizes + (issues.length ? ' · замечаний ' + issues.length : ' · замечаний нет');
   findings.replaceChildren(...issues.map(issue => {
     const item = document.createElement('li');
     item.textContent = issue.width + ' px · ' + (issue.sectionId ? issue.sectionId + ' · ' : '') + issue.message;
     return item;
   }));
   repair.hidden = !issues.some(issue => issue.fix);
   undoRepair.hidden = draft !== repairVersion;
   repair.disabled = false;
   repair.onclick = async () => {
     if (dirtyCopy) { applyContent(); return; }
     if (!currentDraft(draft)) return;
     repair.disabled = true;
     try {
       const candidate = {...draft, composition:correctTypography(draft.composition, issues)};
       const next = await inspectLayout(candidate);
       if (!currentDraft(draft)) return;
       if (!improvesLayout(issues, next)) {
         layoutSummary.textContent = 'Исправление не улучшило результат. Версия сохранена без изменений.';
         return;
       }
       repairVersion = candidate;
       commitDraft(candidate, {issues:next});
     } catch {
       if (currentDraft(draft)) layoutSummary.textContent = 'Не удалось проверить исправление.';
     } finally {
       if (currentDraft(draft)) repair.disabled = false;
     }
   };
 }
 undoRepair.onclick = () => {
   if (aiDraft === repairVersion) stepDraft(false);
 };
 const aiSaveDraft=document.createElement('button');
 aiSaveDraft.type='button'; aiSaveDraft.textContent='Сохранить ИИ-композицию';
 const aiRestoreDraft=document.createElement('button');
 aiRestoreDraft.type='button'; aiRestoreDraft.textContent='Восстановить ИИ-композицию';
 const aiVersionSelect=document.createElement('select');
 aiVersionSelect.setAttribute('aria-label','Сохранённая ИИ-композиция');
 aiVersionSelect.append(new Option('Последняя сохранённая',''));
 const aiRefreshVersions=document.createElement('button');
 aiRefreshVersions.type='button'; aiRefreshVersions.textContent='Показать версии ИИ';
 let versionRequest=0, restoreRequest=0;
 aiVersionSelect.addEventListener('change',()=>{ ++restoreRequest; });
 async function refreshAiVersions(){
   const projectId=result.project.id, request=++versionRequest;
   aiVersionSelect.replaceChildren(new Option('Последняя сохранённая',''));
   try {
     const versions=await listProjectVersions(projectId);
     if(request!==versionRequest || result.project.id!==projectId)return;
     for(const version of versions.filter(v=>v.label==='ИИ-композиция')){
       const option=new Option(new Date(version.createdAt).toLocaleString(),version.id);
       option.dataset.projectId=projectId;
       aiVersionSelect.append(option);
     }
   } catch {if(request===versionRequest && result.project.id===projectId)aiPreviewStatus.textContent='История версий недоступна.';}
 }
 aiRefreshVersions.addEventListener('click',refreshAiVersions);
 const aiExportDraft=document.createElement('button');
 aiExportDraft.type='button'; aiExportDraft.textContent='Скачать ИИ-сайт (HTML)';
 const sceneFile=document.createElement('input');
 sceneFile.id='ai-scene-file';sceneFile.type='file';sceneFile.accept='.json,application/json';sceneFile.hidden=true;
 const attachScene=draftButton('Вставить 3D-проект из JSON',()=>sceneFile.click());
 const interactiveLabel=document.createElement('label');
 const interactiveScene=document.createElement('input');
 interactiveScene.type='checkbox';
 interactiveScene.id='ai-webgl-export';
 interactiveScene.checked=true;
 interactiveLabel.append(interactiveScene,' Интерактивное 3D в HTML');
 const offlineLabel=document.createElement('label');
 const offlineScene=document.createElement('input');
 offlineScene.type='checkbox';
 offlineScene.id='ai-offline-3d';
 offlineScene.checked=false;
 offlineLabel.hidden=!interactiveScene.checked;
 offlineLabel.append(offlineScene,' Встроить Three.js для 3D без сети. Если отключить, библиотека загрузится с jsDelivr.');
 interactiveScene.addEventListener('change',()=>{offlineLabel.hidden=!interactiveScene.checked;});
 sceneFile.onchange=async()=>{
   const file=sceneFile.files?.[0];
   sceneFile.value='';
   if(!file||!aiDraft)return;
   if(dirtyCopy&&!applyContent())return;
   const draft=aiDraft;
   try{
     if(file.size>128*1024)throw new Error('size');
     const {importSceneProject}=await import('../src/engine/ai-scene-project.js');
     const project=importSceneProject(await file.text());
     if(!project.valid)throw new Error('scene');
     if(!currentDraft(draft)||dirtyCopy)return;
     commitDraft({...draft,assets:{...draft.assets,spatial:{source:'project',scene:project.scene}}});
     aiPreviewStatus.textContent='Сцена добавлена. 3D запускается автоматически; при недоступности WebGL останется SVG.';
   }catch{aiPreviewStatus.textContent='Выберите JSON из 3D-редактора размером до 128 КиБ.';}
 };
 aiEditPanel.append(attachScene,sceneFile,interactiveLabel,offlineLabel,aiSaveDraft,aiExportDraft);
 function groupControls(title, fields, action) {
   const group = document.createElement('fieldset');
   const legend = document.createElement('legend');
   legend.textContent = title;
   group.append(legend);
   action.before(group);
   for (const input of Object.values(fields)) group.append(input.closest('label'));
   group.append(action);
   return group;
 }
 groupControls('Оформление секции',aiStyleFields,aiApplyStyle).after(aiSectionSpatial.element);
 const placement = groupControls('Положение в сетке',aiPlacementFields,aiApplyPlacement);
 placement.before(groupControls('Типографика',aiTypeFields,aiApplyType),aiElementSpatial.element);
 aiExportDraft.addEventListener('click',async()=>{
   if (dirtyCopy && !applyContent()) return;
   const draft=aiDraft;
   if(!draft || draft.projectId!==result.project.id) return;
   if(draft===primaryEditorDraft){
     renderPendingChanges();
     if(!currentDraft(draft)||result.primary?.status!=='ready')return;
     try{
       let html=result.html;
       if(offlineScene.checked&&html.includes('data-uds-player'))html=await (await import('./offline-scene.js')).embedSceneRuntime(html);
       if(!currentDraft(draft)||dirtyCopy)return;
       download('ai-site.html',html,'text/html;charset=utf-8');
       aiPreviewStatus.textContent='Основной HTML подготовлен к скачиванию.';
     }catch{aiPreviewStatus.textContent='Не удалось экспортировать основной AI-сайт.';}
     return;
   }
   try {
     const rendered=renderDraft(draft,{interactive:interactiveScene.checked});
     const hasSpatialAsset=Boolean(draft.assets?.spatial?.scene);
     if(interactiveScene.checked&&hasSpatialAsset&&!rendered.html.includes('data-uds-player')&&!rendered.html.includes('data-ai-transition-geometry=')){
       aiPreviewStatus.textContent='Сначала добавьте 3D-сцену или отключите интерактивное 3D.';
       return;
     }
     if(aiDraft!==draft || result.project.id!==draft.projectId) return;
     const hasTransitions=rendered.html.includes('data-ai-transition-geometry=');
     const bodyHtml=hasTransitions?(await import('../src/engine/ai-transition-player.js')).appendTransitionPlayer(rendered.html):rendered.html;
     if(!currentDraft(draft)||dirtyCopy)return;
     let html='<!doctype html><html lang="ru"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>'+esc(draft.content.title || result.project.brand || 'Индивидуальный сайт')+'</title><meta name="description" content="'+esc(draft.content.description || result.project.description || '')+'"><style>body{margin:0}'+rendered.css+'</style></head><body>'+bodyHtml+'</body></html>';
     const offline=interactiveScene.checked&&offlineScene.checked&&bodyHtml.includes('data-uds-player');

     if(offline){
       html=await (await import('./offline-scene.js')).embedSceneRuntime(html);
       if(!currentDraft(draft)||dirtyCopy)return;
     }
     const url=URL.createObjectURL(new Blob([html],{type:'text/html;charset=utf-8'}));
     const link=document.createElement('a');
     link.href=url; link.download=offline?'ai-site-offline-3d.html':'ai-site.html';
     document.body.append(link);
     try {link.click();} finally {link.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);}
     aiPreviewStatus.textContent='HTML подготовлен к скачиванию.';
   } catch(error) {aiPreviewStatus.textContent=error?.message==='Offline transition runtime requires rebuild'?'Обновите студию или отключите автономный режим: встроенный 3D-движок устарел.':'Не удалось экспортировать ИИ-композицию.';}
 });
 function aiDraftKey(){return 'uds.ai-composition.v1:'+result.project.id;}
 aiSaveDraft.addEventListener('click',async()=>{
   if (dirtyCopy && !applyContent()) return;
   if(!aiDraft || aiDraft.projectId!==result.project.id){aiPreviewStatus.textContent='Сначала создайте композицию для текущего проекта.';return;}
   const projectId=result.project.id;
   const draft={...aiDraft,layoutReview:layoutReviews.get(aiDraft) || null};
   aiSaveDraft.disabled=true;
   try {
     await saveProjectVersion({projectId,raw:result.exported,analysis:currentAnalysis(),label:'ИИ-композиция',aiDraft:draft});
     if(result.project.id===projectId) {aiPreviewStatus.textContent='ИИ-композиция сохранена в истории проекта.';void refreshAiVersions();}
   } catch {
     if(result.project.id===projectId) aiPreviewStatus.textContent='Не удалось сохранить композицию: хранилище недоступно или заполнено.';
   } finally {aiSaveDraft.disabled=false;}
 });
 aiRestoreDraft.addEventListener('click',async()=>{
   const projectId=result.project.id;
   if(dirtyCopy && !applyContent())return;
   const legacyKey=aiDraftKey();
   const selected=aiVersionSelect.selectedOptions[0];
   const versionId=selected?.dataset.projectId===projectId?selected.value:'';
   const originalDraft=aiDraft;
   const request=++restoreRequest;
   const canRestore=()=>{
     if(request!==restoreRequest || result.project.id!==projectId || aiPreviewButton.disabled ||
       aiDraft!==originalDraft || aiVersionSelect.value!==versionId) return false;
     if(!dirtyCopy)return true;
     aiPreviewStatus.textContent='Восстановление отменено. Новые правки текста сохранены в редакторе.';
     return false;
   };
   try {
     let saved=null;
     try {
       const versions=await listProjectVersions(projectId);
       for(const version of versions){
         if(version.label!=='ИИ-композиция' || (versionId && version.id!==versionId)) continue;
         const snapshot=await getProjectVersion(version.id);
         if(snapshot?.aiDraft?.projectId===projectId){saved=snapshot.aiDraft;break;}
       }
     } catch { /* Legacy localStorage remains readable if IndexedDB is unavailable. */ }
     if(!canRestore()) return;
     if(!saved && versionId){aiPreviewStatus.textContent='Выбранная версия недоступна. Обновите список.';return;}
     if(!saved) saved=JSON.parse(localStorage.getItem(legacyKey) || 'null');
     if(!saved || saved.projectId!==projectId){aiPreviewStatus.textContent='Нет сохранённой композиции для этого проекта.';return;}
     const {validateAiComposition}=await import('../src/engine/ai-composition.js');
     const checked=validateAiComposition(saved.composition);
     if(!checked.valid) throw new Error('Invalid composition');
     const rendered=renderDraft({...saved,composition:checked.composition});
     if(!canRestore()) return;
     draftHistory.clear(); updateHistory();
     setAiChoices([]);
     aiDraft={projectId,composition:checked.composition,content:saved.content,assets:saved.assets};
     primaryEditorDraft=primaryEditorSnapshot=null;interactiveScene.disabled=false;
     showAiPreview(rendered);
     refreshAiSectionSelect(); aiEditPanel.hidden=false; aiPreviewFrame.hidden=false;
     void reviewDraft();
     aiPreviewStatus.textContent='Сохранённая ИИ-композиция восстановлена.';
   } catch {if(canRestore()) aiPreviewStatus.textContent='Не удалось восстановить сохранённую композицию.';}
 });
 function refreshAiSectionSelect(selected) {
   aiSectionSelect.replaceChildren(...aiDraft.composition.sections.map(s=>new Option(s.purpose,s.id)));
   aiSectionSelect.value=aiDraft.composition.sections.some(s=>s.id===selected)?selected:aiDraft.composition.sections[0].id;
   syncAiStyleFields();
   refreshAiElements();
 }
 async function moveAiSection(delta) {
   if(!aiDraft) return;
   const id=aiSectionSelect.value;
   const index=aiDraft.composition.sections.findIndex(s=>s.id===id)+delta;
   return applyAiEdit({type:'move-section',sectionId:id,index});
 }
 async function applyAiEdit(operation) {
   if (dirtyCopy && !applyContent()) return;
   if(!aiDraft || aiDraft.projectId!==result.project.id) return;
   const draft=aiDraft;
   const {editAiComposition}=await import('../src/engine/ai-composition-edit.js');
   if(aiDraft!==draft || result.project.id!==draft.projectId) return;
   const edited=editAiComposition(draft.composition,operation);
   if(!edited.valid) {aiPreviewStatus.textContent='Изменение отклонено: '+edited.errors.join('; ');return;}
   try {
     commitDraft({...draft,composition:edited.composition});
   } catch { aiPreviewStatus.textContent='Не удалось обновить композицию.'; }
 }
 aiMoveUp.addEventListener('click',()=>moveAiSection(-1));
 aiMoveDown.addEventListener('click',()=>moveAiSection(1));
 $('#auto-endpoint')?.closest('.field')?.append(aiPipelineLabel,...aiAssetOptions.map(o=>o.wrapper),local3d,sceneBrief,budgetLabel,budgetNote,aiPreviewButton,cancelDesign,designUsage,aiRefreshVersions,aiVersionSelect,aiRestoreDraft,aiPreviewStatus,aiEditPanel,aiPreviewFrame);
 aiPreviewButton.addEventListener('click',async()=>{
   const endpoint=($('#auto-endpoint')?.value || getDefaultAiEndpoint()).trim();
   if (!endpoint) {aiPreviewStatus.textContent='Укажите адрес AI-сервера';return;}
   if(designRun)return;
   if(!limitInput.value || !limitInput.checkValidity()){
     aiPreviewStatus.textContent='Укажите целый лимит от '+limitInput.min+' до '+limitInput.max+'.';
     limitInput.focus();
     return;
   }
   if(dirtyCopy && !applyContent())return;
   const projectId=result.project.id;
   const controller=new AbortController();
   ++restoreRequest;
   const originalDraft=aiDraft;
   designRun=controller;
   const started=Date.now();
   const timeout=setTimeout(()=>controller.abort('timeout'),180000);
   const settings=[aiPreviewButton,aiRestoreDraft,aiPipelineToggle,limitInput,localToggle,sceneBrief,...aiAssetOptions.map(o=>o.input)];
   settings.forEach(el=>el.disabled=true);
   cancelDesign.hidden=false;
   designUsage.textContent='';
   aiPreviewFrame.hidden=aiEditPanel.hidden=true;
   aiPreviewStatus.textContent=aiPipelineToggle.checked?'ИИ-команда проектирует концепцию, структуру и макет…':'ИИ проектирует композицию…';
   try {
     // The editor mutates state.raw in place, including before its debounced render.
     // Use the exact input of this run even if an edit lands during module loading.
     const input=JSON.stringify(state.raw);
     const {generateAiPreview}=await import('../src/engine/index.js');
     if(controller.signal.aborted)throw new Error('cancelled');
     let preview=await generateAiPreview(JSON.parse(input),{endpoint,pipeline:aiPipelineToggle.checked,
       svg:aiAssetOptions[0].input.checked,motion:aiAssetOptions[1].input.checked,scene:localToggle.checked?'procedural':aiAssetOptions[2].input.checked,
       sceneBrief:sceneBrief.value,mobile:matchMedia('(max-width: 850px)').matches,
       compare:aiAssetOptions[3].input.checked,refine:aiAssetOptions[4].input.checked,
       maxCalls:Number(limitInput.value),signal:controller.signal});
     if(result.project.id!==projectId)return;
     if(controller.signal.aborted)throw new Error('cancelled');
     reportDesignUsage(preview,started);
     if(aiDraft!==originalDraft || dirtyCopy || JSON.stringify(state.raw)!==input){
       aiPreviewStatus.textContent='Проект изменился во время генерации. Устаревший результат не применён.';
       return;
     }
     if(preview.source!=='ai'){
       const failure=preview.failureCode==='call_budget_exhausted'?'Не хватило обращений для завершения макета. Предыдущий результат сохранён.':'ИИ-композиция недоступна. Шаблон не подставлен. Основной проект не изменён.';
       aiPreviewStatus.textContent=[failure,designFailureMessage(preview)].filter(Boolean).join(' ');
       return;
     }
     // A bounded local correction cycle on generated 3D only. Never spend an
     // additional provider call or publish a stale candidate after an edit.
     let orbitNote='',orbitOriginal=null;
     if(preview.assets?.spatial?.scene&&!navigator.connection?.saveData&&!(navigator.deviceMemory<=2)){
       const active=()=>result.project.id===projectId&&!controller.signal.aborted&&aiDraft===originalDraft&&!dirtyCopy&&JSON.stringify(state.raw)===input;
       if(active())aiPreviewStatus.textContent='Проверяем 3D на четырёх ракурсах…';
       try{
         const {repairGeneratedOrbit}=await import('./scene-orbit-repair.js');
         const repair=await repairGeneratedOrbit(preview.assets.spatial,{active,allowMotion:aiAssetOptions[1].input.checked&&!matchMedia('(prefers-reduced-motion: reduce)').matches});
         if(active()&&repair.status==='repaired'){
           const next={...preview,assets:{...preview.assets,spatial:repair.spatial}};
           const rendered=renderDraft(next);
           if(!rendered.warnings?.length){
             orbitOriginal={projectId,composition:preview.composition,content:preview.content,assets:preview.assets};
             preview={...next,html:rendered.html,css:rendered.css};
             orbitNote=' 3D: локальная коррекция подтверждена повторной проверкой четырёх ракурсов.';
           }
         }else if(active()&&repair.status==='unchanged'&&repair.before&&!repair.before.issues.length){
           orbitNote=' 3D: локальная проверка четырёх ракурсов пройдена.';
         }
       }catch{/* Preserve the original AI result when local QA is unavailable. */}
       if(controller.signal.aborted)throw new Error('cancelled');
       if(!active()){
         if(result.project.id===projectId)aiPreviewStatus.textContent='Проект изменился во время проверки 3D. Устаревший результат не применён.';
         return;
       }
     }
     const options=preview.alternatives?.length?[preview,...preview.alternatives].map(item=>({
       name:'Макет ИИ №'+item.variant,composition:item.composition,assets:item.assets,
       concept:item.direction?.concept,score:item.review.score,
       profile:'Сравнение макетов ИИ. SVG-графика и анимации от ИИ относятся к исходному макету.'
     })):[];
     setAiChoices(options);
     showAiPreview(preview,preview);
     aiPreviewFrame.hidden=false;
     draftHistory.clear();
     if(orbitOriginal)draftHistory.record(orbitOriginal);
     updateHistory();
     aiDraft={projectId,composition:preview.composition,content:preview.content,assets:preview.assets};
     primaryEditorDraft=primaryEditorSnapshot=null;interactiveScene.disabled=false;
     refreshAiSectionSelect();aiEditPanel.hidden=false;
     void reviewDraft();
     const volume=preview.spatialUi;
     const volumeNote=volume?' Объёмные поверхности: '+volume.surfaces+', рельефный текст: '+volume.extrusions+', индивидуальные контуры: '+volume.contours+'.':'';
     aiPreviewStatus.textContent='ИИ-композиция готова. Структурная оценка: '+preview.review.score+'/100. '+(preview.direction?.concept||'')+
       volumeNote+orbitNote+
       (preview.warnings?.includes('spatial UI intent not applied')?' Запланированное объёмное оформление не удалось реализовать; сохранён корректный макет.':'')+
       (preview.warnings?.includes('invalid spatial decoration omitted')?' Некорректные параметры объёма исключены; сохранено допустимое оформление.':'')+
       (preview.warnings?.includes('section order restored')?' Восстановлен порядок секций по плану UX.':'')+
       (preview.warnings?.includes('content role repaired')?' Исправлены семантические роли элементов по исходному типу контента.':'')+
       (preview.warnings?.includes('element notation repaired')?' Исправлены обозначения элементов ответа ИИ; исходный контент сохранён.':'')+
       (preview.warnings?.includes('numeric layout repaired')?' Автоматически исправлены параметры сетки или оформления; контент и структура сохранены.':'')+
       (aiAssetOptions[3].input.checked&&!options.length?' Получен один проверенный макет. Повторяющиеся варианты не добавляются.':'')+
       (preview.warnings?.some(w=>!['section order restored','content role repaired','element notation repaired','numeric layout repaired'].includes(w))?' Часть дополнительных эффектов недоступна.':'');
     if(options.length){
       aiPreviewStatus.textContent+=' Получено оригинальных макетов: '+options.length+' из 10.';
       clearTimeout(timeout);
       cancelDesign.hidden=true;
       await compareLayouts(options,true);
     }
   } catch {
     if(result.project.id===projectId && controller.signal.reason!=='project-changed'){
       aiPreviewStatus.textContent=controller.signal.aborted?
         (controller.signal.reason==='timeout'?'Истекло время ожидания.':'Проектирование остановлено.'):'Не удалось создать ИИ-композицию.';
       if(controller.signal.aborted)designUsage.textContent='Уже отправленные запросы могут учитываться провайдером.';
     }
   } finally {
     clearTimeout(timeout);
     designRun=null;
     settings.forEach(el=>el.disabled=false);
     cancelDesign.hidden=true;
     if (aiDraft && currentDraft(aiDraft)) aiEditPanel.hidden=aiPreviewFrame.hidden=false;
   }
 });

 // Primary editing is explicit; independent experiments never replace the project.
 $('#primary-design-edit').addEventListener('click',()=>{
   renderPendingChanges();
   if(designRun){aiPreviewStatus.textContent='Дождитесь завершения отдельной генерации или остановите её.';return;}
   if(dirtyCopy&&!applyContent())return;
   const active=readPrimaryEditor(state.raw);
   if(!active)return;
   if(aiDraft!==primaryEditorDraft||primaryEditorSnapshot!==state.raw.aiPrimaryDraft||!aiDraft){
     resetVisual();setAiChoices([]);draftHistory.clear();
     aiDraft=primaryEditorDraft=active;
     primaryEditorSnapshot=state.raw.aiPrimaryDraft;
     showAiPreview(renderDraft(active));
     refreshAiSectionSelect();updateHistory();
     void reviewDraft();
   }
   aiEditPanel.hidden=aiPreviewFrame.hidden=false;
   interactiveScene.checked=true;
   interactiveScene.disabled=true;
   offlineLabel.hidden=false;
   aiPreviewStatus.textContent='Редактирование основного AI-сайта. Правки автоматически сохраняются в проекте.';
   if(document.body.classList.contains('workspace-settings-collapsed'))$('#toggle-settings').click();
   $('#ptab-own').click();
   aiEditPanel.scrollIntoView({block:'start'});
 });
 syncPrimaryEditor=()=>{
   const active=aiDraft&&aiDraft===primaryEditorDraft;
   if(active&&(result.primary?.status!=='ready'||state.raw.aiPrimaryDraft!==primaryEditorSnapshot)){
     resetVisual();++previewRevision;draftHistory.clear();updateHistory();
     aiDraft=primaryEditorDraft=primaryEditorSnapshot=null;
     dirtyCopy=false;
     aiEditPanel.hidden=aiPreviewFrame.hidden=true;
     aiPreviewFrame.removeAttribute('srcdoc');
     aiPreviewStatus.textContent='Основной проект изменён. Откройте актуальную AI-композицию.';
   }
   interactiveScene.disabled=!!aiDraft&&aiDraft===primaryEditorDraft;
 };
