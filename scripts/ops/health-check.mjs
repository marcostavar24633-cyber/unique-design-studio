#!/usr/bin/env node
import { classifyPublishedRelease } from './stable-release.mjs';
import { pathToFileURL } from 'node:url';
import { recheckHealth } from './recovery-policy.mjs';
import { buildRepairPlan, reconcileObservation, readObservation } from './repair-plan.mjs';

const DEFAULT_SITE_URL = 'https://marcostavar24633-cyber.github.io/unique-design-studio/';
const DEFAULT_WORKER_URL = 'https://unique-design-studio-ai.marcostavar24633.workers.dev';
const ORIGIN = 'https://marcostavar24633-cyber.github.io';
const TIMEOUT_MS = 15_000;

export async function lookupReleaseCI(commit, fetchImpl = fetch, token = process.env.GITHUB_TOKEN || process.env.GH_TOKEN) {
  if (!isReleaseManifest({ schema: 1, commit })) return 'unverified';
  try {
    const url = new URL('https://api.github.com/repos/marcostavar24633-cyber/unique-design-studio/actions/workflows/ci.yml/runs');
    url.searchParams.set('head_sha', commit);
    url.searchParams.set('branch', 'main');
    url.searchParams.set('per_page', '100');
    const headers = { Accept: 'application/vnd.github+json' };
    if (token) headers.Authorization = `Bearer ${token}`;
    const { response, data } = await requestJson(url, { headers }, fetchImpl);
    if (response.ok) return classifyPublishedRelease(commit, data?.workflow_runs);
    // Public repository: a restricted workflow token may lack Actions read access.
    if (token && [401, 403].includes(response.status)) {
      const publicResult = await requestJson(url, { headers: { Accept: 'application/vnd.github+json' } }, fetchImpl);
      if (publicResult.response.ok) return classifyPublishedRelease(commit, publicResult.data?.workflow_runs);
    }
    return 'unverified';
  } catch { return 'unverified'; }
}

export function isReleaseManifest(value) {
  return value?.schema === 1 && typeof value.commit === 'string' && /^[a-f0-9]{40}$/i.test(value.commit);
}

export function isWorkerHealthPayload(value) {
  return value?.ok === true && value?.service === 'unique-design-studio-ai';
}

export function isAiProbePayload(value) {
  return Boolean(value?.review && typeof value.review === 'object'
    && Array.isArray(value.review.recommendations)
    && ['review-needed', 'looks-good'].includes(value.review.status)
    && value.review.safety?.autoApplied === false);
}

async function requestJson(url, options = {}, fetchImpl = fetch) {
  const response = await fetchImpl(url, {
    ...options,
    signal: AbortSignal.timeout(options.timeoutMs || TIMEOUT_MS),
  });
  const text = await response.text();
  let data = null;
  try { data = text ? JSON.parse(text) : null; } catch {}
  return { response, data, text };
}

export function redactDiagnostic(value) {
  return String(value || '')
    .replace(/[\r\n\t]+/g, ' ')
    .replace(/\bBearer\s+[^\s,;]+/gi, 'Bearer [REDACTED]')
    .replace(/\b(?:sk-[A-Za-z0-9_-]{12,}|(?:api[_-]?key|access[_-]?token|secret)\s*[:=]\s*["']?[^\s,"'<>]{6,})/gi, '[REDACTED]')
    .replace(/\b(?:gh[pousr]_[A-Za-z0-9_]{8,}|github_pat_[A-Za-z0-9_]{8,}|AIza[A-Za-z0-9_-]{20,})\b/g, '[REDACTED]')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 240);
}

export function summarizeHttpFailure({ data, text, response }) {
  if (data && typeof data === 'object') {
    const fields = ['error', 'details', 'provider', 'model', 'route'];
    const summary = fields
      .filter(key => typeof data[key] === 'string' && data[key].trim())
      .map(key => `${key}=${redactDiagnostic(data[key])}`);
    const generation = data.generation;
    if (generation && typeof generation === 'object') {
      for (const key of ['mode', 'status', 'stage']) {
        if (typeof generation[key] === 'string' && generation[key].trim()) summary.push(`generation.${key}=${redactDiagnostic(generation[key])}`);
      }
    }
    return summary.length ? ` (${summary.join('; ')})` : '';
  }
  const contentType = response.headers.get('content-type') || '';
  const title = text.match(/<title[^>]*>([^<]{1,160})<\/title>/i)?.[1];
  const summary = [contentType ? `content-type=${redactDiagnostic(contentType)}` : '', title ? `title=${redactDiagnostic(title)}` : ''].filter(Boolean);
  return summary.length ? ` (${summary.join('; ')})` : '';
}

export function repairHint(failure) {
  const message = String(failure.message || '');
  if (failure.label === 'Studio Pages') {
    return 'Проверьте последний Pages deployment и ответ главного URL; повторную публикацию выполняйте только после подтверждения сбоя deployment.';
  }
  if (failure.label === 'AI Worker /health') {
    return 'Сверьте последнюю версию Worker и её health-ответ. Не запускайте rollback без проверки конкретной last-known-good версии.';
  }
  if (failure.label === 'Workers AI binding') {
    return 'Сначала сравните /api/diagnostics с конфигурацией binding AI; inference probe не поможет, пока binding не подтверждён.';
  }
  if (failure.label === 'Workers AI inference') {
    if (/HTTP 429\b/.test(message)) return 'Проверьте квоту и ограничение частоты по уже имеющейся статистике; не повторяйте AI-запрос до выяснения доступного лимита.';
    if (/HTTP 401\b|HTTP 403\b/.test(message)) return 'Проверьте разрешённый Origin и доступ к выбранному AI-маршруту; не публикуйте ключи и заголовки авторизации в отчёте.';
    if (/HTTP 502\b/.test(message)) return 'Сопоставьте безопасные поля error/details/provider/model/route с логом этого запуска и Worker analytics. Сам статус 502 не устанавливает причину.';
    if (/timeout|timed out/i.test(message)) return 'Сверьте длительность запроса и временные метки Worker; одиночный тайм-аут не является основанием для повторного платного вызова или rollback.';
    return 'Изучите полный результат шага Health Monitor и /api/diagnostics; не запускайте повторный inference, пока не определены причина и расход квоты.';
  }
  return 'Сверьте детали сбоя с соответствующим GitHub Actions run и диагностикой сервиса; автоматические исправления не выполнялись.';
}

async function checkUrl(label, url, options = {}) {
  const { response, data, text } = await requestJson(url, options);
  if (!response.ok) throw new Error(`${label}: HTTP ${response.status}${summarizeHttpFailure({ data, text, response })}`);
  return { label, status: response.status, data, text };
}

async function reportFailure(failures, { aiProbe = false, retries = [] } = {}) {
  const token = process.env.GITHUB_TOKEN || process.env.GH_TOKEN;
  const repo = process.env.GITHUB_REPOSITORY || 'marcostavar24633-cyber/unique-design-studio';
  if (!token) throw new Error('GITHUB_TOKEN отсутствует: не удалось создать Issue');
  const api = `https://api.github.com/repos/${repo}`;
  const headers = {
    Authorization: `Bearer ${token}`,
    Accept: 'application/vnd.github+json',
    'X-GitHub-Api-Version': '2022-11-28',
    'Content-Type': 'application/json',
  };
  const title = '[Autonomy Monitor] Проверка доступности Unique Design Studio';
  const runId = String(process.env.GITHUB_RUN_ID || '').match(/^\d+$/)?.[0];
  const serverUrl = String(process.env.GITHUB_SERVER_URL || 'https://github.com').replace(/\/+$/, '');
  const runUrl = runId ? `${serverUrl}/${repo}/actions/runs/${runId}` : '';
  const list = await fetch(`${api}/issues?state=open&per_page=100`, { headers });
  if (!list.ok) throw new Error(`GitHub issue lookup failed: HTTP ${list.status}`);
  const issues = await list.json();
  const existing = Array.isArray(issues) ? issues.find(item => item.title === title && !item.pull_request) : null;
  const now = new Date().toISOString();
  const previous = readObservation(existing?.body?.match(/<!-- uds-observation: (.*?) -->/)?.[1] || '', now);
  if (!failures.length && !existing) return;
  const { observation, recurrence } = reconcileObservation(failures, previous, now, { aiProbe });
  const body = [
    failures.length ? 'Автоматический монитор обнаружил сбой.' : 'Текущие выполненные проверки успешны; непроверенные компоненты не считаются восстановленными.',
    `<!-- uds-observation: ${JSON.stringify(observation)} -->`,
    ...recurrence.map(item => `- ${item.label}: ${item.status}`),
    ...retries.map(item => `- Повторная проверка ${item.label}: попытка ${item.attempt}`),
    ...[...new Set(retries.map(item => item.label))].filter(label => !failures.some(item => item.label === label)).map(label => `- ${label}: восстановлен после повторной проверки`),
    '',
    `Время UTC: ${new Date().toISOString()}`,
    ...(runUrl ? [`Запуск Health Monitor: ${runUrl}`] : []),
    '',
    ...failures.map(item => `- **${item.label}**: ${redactDiagnostic(item.message)}`),
    '',
    '## Диагностический план Repair Agent',
    ...buildRepairPlan(failures).steps.map(step => `- ${step.service}: ${step.action}`),
    '',
    '## Следующие безопасные шаги',
    ...failures.map(item => `- **${item.label}**: ${repairHint(item)}`),
    '',
    'Рекомендации основаны на типе проверки и не подтверждают первопричину. Автоматические повторы AI, rollback и изменения кода не выполняются.',
    '',
    'Проверьте GitHub Actions → Health Monitor. Секреты и тела пользовательских запросов в отчёт не включаются.',
  ].join('\n');

  const endpoint = existing ? `${api}/issues/${existing.number}` : `${api}/issues`;
  const payload = existing ? { body } : { title, body };
  const result = await fetch(endpoint, { method: existing ? 'PATCH' : 'POST', headers, body: JSON.stringify(payload) });
  if (!result.ok) throw new Error(`GitHub issue report failed: HTTP ${result.status}`);
  const issue = await result.json();
  console.log(`Health failure recorded: ${existing ? existing.html_url : issue.html_url}`);
}

export async function runHealthChecks({ siteUrl = process.env.SITE_URL || DEFAULT_SITE_URL, workerUrl = process.env.WORKER_URL || DEFAULT_WORKER_URL, aiProbe = false, workerOnly = false } = {}) {
  const failures = [];
  const results = [];
  const retries = [];
  const retryOptions = { onRetry: ({ label, attempt }) => { retries.push({ label, attempt }); results.push(`${label}: retry ${attempt}`); } };
  if (!workerOnly) {
    try {
      await recheckHealth('Studio Pages', async () => {
        const site = await checkUrl('Studio Pages', siteUrl, { headers: { Accept: 'text/html' } });
        if (!/<!doctype html|<html/i.test(site.text)) throw new Error('ответ не похож на HTML-страницу');
      }, retryOptions);
      results.push('Studio Pages: OK');
      try {
        const release = await requestJson(new URL('release.json', siteUrl.replace(/\/?$/, '/')), { headers: { Accept: 'application/json' }, cache: 'no-store' });
        if (release.response.ok && isReleaseManifest(release.data)) {
          results.push(`Studio release: ${release.data.commit}`);
          results.push(`Studio release CI: ${await lookupReleaseCI(release.data.commit)}`);
        }
        else results.push('Studio release: UNVERIFIED');
      } catch { results.push('Studio release: UNVERIFIED'); }
    } catch (error) { failures.push({ label: 'Studio Pages', message: error.message }); }
  }

  try {
    await recheckHealth('AI Worker /health', async () => {
      const health = await checkUrl('AI Worker /health', new URL('/health', workerUrl));
      if (!isWorkerHealthPayload(health.data)) throw new Error('неожиданный JSON health-ответ');
    }, retryOptions);
    results.push('AI Worker /health: OK');
  } catch (error) { failures.push({ label: 'AI Worker /health', message: error.message }); }

  try {
    const diagnostics = await checkUrl('AI Worker /api/diagnostics', new URL('/api/diagnostics', workerUrl), {
      headers: { Origin: ORIGIN, Accept: 'application/json' },
    });
    if (diagnostics.data?.ok !== true || diagnostics.data?.runtime?.workersAiBindingConfigured !== true) {
      throw new Error('Workers AI binding не подтверждён диагностикой');
    }
    results.push('Workers AI binding: OK');
  } catch (error) { failures.push({ label: 'Workers AI binding', message: error.message }); }

  if (aiProbe && failures.some(item => item.label === 'AI Worker /health' || item.label === 'Workers AI binding')) {
    results.push('Workers AI inference: SKIPPED (Worker health or binding failed)');
  } else if (aiProbe) {
    try {
      const probe = await checkUrl('Workers AI inference probe', new URL('/api/generate-landing', workerUrl), {
        method: 'POST',
        headers: { Origin: ORIGIN, 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({
          task: 'design-review',
          project: {
            niche: 'кофейня',
            brand: 'Тестовая кофейня',
            title: 'Кофе каждый день',
            description: 'Небольшая проверка структуры ответа',
            cta: 'Посмотреть меню',
            targetAudience: 'Гости кофейни',
            mainOffer: 'Кофе и выпечка',
            services: ['Кофе'],
            advantages: ['Свежая обжарка'],
            faqs: [],
          },
          designPrompt: 'Сделай одну короткую рекомендацию для smoke test. Не используй внешние данные.',
        }),
        timeoutMs: 120_000,
      });
      if (!isAiProbePayload(probe.data)) throw new Error('инференция не вернула корректный контракт Design Review');
      results.push('Workers AI inference: OK');
    } catch (error) { failures.push({ label: 'Workers AI inference', message: error.message }); }
  }

  for (const item of results) console.log(item);
  if (failures.length) {
    try { await reportFailure(failures, { aiProbe, retries }); }
    catch (error) { console.error(`Не удалось создать Issue: ${error.message}`); }
    for (const item of failures) console.error(`FAIL ${item.label}: ${redactDiagnostic(item.message)}`);
    process.exitCode = 1;
  }
  if (!failures.length && (process.env.GITHUB_TOKEN || process.env.GH_TOKEN)) {
    try { await reportFailure([], { aiProbe, retries }); }
    catch (error) { console.error('Не удалось обновить историю восстановления:', redactDiagnostic(error.message)); }
  }
  const recovered = [...new Set(retries.map(item => item.label))].filter(label => !failures.some(item => item.label === label));
  for (const label of recovered) console.log(`${label}: recovered after retry`);
  return { ok: failures.length === 0, results, failures, retries, recovered };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  runHealthChecks({ aiProbe: process.argv.includes('--ai'), workerOnly: process.argv.includes('--worker-only') }).catch(error => {
    console.error(error.message);
    process.exitCode = 1;
  });
}

