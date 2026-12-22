// Worker AI-генерации (worker/index.js): полнота ответа, повтор, ограничение частоты.
import test from 'node:test';
import assert from 'node:assert/strict';
import worker from '../worker/index.js';
import { MAX_OUTPUT_TOKENS, FALLBACK_LIMIT, allowRequest, missingFields, modelOutput, aboutNiche } from '../worker/ai-utils.js';
import { isQuotaError, runTextModel, DEFAULT_NVIDIA_MODEL, isFreeAiMode, isNvidiaFallbackEnabled } from '../worker/nvidia.js';

const ORIGIN = 'https://marcostavar24633-cyber.github.io';
let ip = 0;
const request = (body, { origin = ORIGIN, from = `10.0.0.${++ip}` } = {}) => new Request('https://w.dev/api/generate-landing', {
  method: 'POST', headers: { Origin: origin, 'Content-Type': 'application/json', 'CF-Connecting-IP': from }, body: JSON.stringify(body),
});
const full = { title: 'Заголовок', description: 'Кофейня у дома', cta: 'Записаться', services: [['Услуга', 'Описание']] };
const aiReturning = (...answers) => {
  const calls = [];
  return { calls, AI: { run: async (model, opts) => { calls.push(opts); const a = answers[Math.min(calls.length - 1, answers.length - 1)]; if (a instanceof Error) throw a; return { response: a }; } } };
};

test('текстовая генерация всегда использует прямой Workers AI binding, игнорируя старые Gateway vars', async () => {
  const env = { ...aiReturning(JSON.stringify(full)), GATEWAY_API_URL: 'https://gateway.example', GATEWAY_PROJECT_TOKEN: 'legacy-token-must-not-be-used' };
  const res = await worker.fetch(request({ niche: 'кофейня' }), env);
  const body = await res.json();
  assert.equal(res.status, 200);
  assert.equal(body.landing.title, 'Заголовок');
  assert.equal(body.provider, 'cloudflare');
  assert.equal(env.calls.length, 1);
});

test('Gateway vars без Workers AI binding не включают обходной маршрут', async () => {
  const previousFetch = globalThis.fetch;
  let networkCalls = 0;
  globalThis.fetch = async () => { networkCalls++; throw new Error('external route must not be called'); };
  try {
    const env = { GATEWAY_API_URL: 'https://gateway.example', GATEWAY_PROJECT_TOKEN: 'legacy-token' };
    const res = await worker.fetch(request({ niche: 'кофейня' }), env);
    assert.equal(res.status, 503);
    assert.match((await res.json()).error, /Workers AI binding AI не настроен/);
    assert.equal(networkCalls, 0);
  } finally { globalThis.fetch = previousFetch; }
});

test('распознаются только явные ошибки квоты и HTTP 429', () => {
  assert.equal(isQuotaError(Object.assign(new Error('Too many requests'), { status: 429 })), true);
  assert.equal(isQuotaError(new Error('Daily neuron limit exceeded')), true);
  assert.equal(isQuotaError(new Error('3036: You have used up your daily free allocation of 10,000 neurons.')), true);
  assert.equal(isQuotaError(new Error('3036')), true);
  assert.equal(isQuotaError(new Error('429')), true);
  assert.equal(isQuotaError(new Error('RESOURCE_EXHAUSTED')), true);
  assert.equal(isQuotaError(Object.assign(new Error('Internal error'), { status: 500 })), false);
  assert.equal(isQuotaError(new Error('Invalid JSON response')), false);
  assert.equal(DEFAULT_NVIDIA_MODEL, 'nvidia/nemotron-3.5-lightning-30b-a3b');
});

test('NVIDIA NIM вызывается только после квотной ошибки Workers AI и получает OpenAI-compatible payload', async () => {
  const previousFetch = globalThis.fetch;
  let sent;
  globalThis.fetch = async (url, init) => {
    sent = { url: String(url), init };
    return new Response(JSON.stringify({
      model: 'nvidia/test-model',
      choices: [{ message: { role: 'assistant', content: '{"ok":true}' } }],
      usage: { prompt_tokens: 11, completion_tokens: 7, total_tokens: 18 },
    }), { status: 200, headers: { 'Content-Type': 'application/json' } });
  };
  try {
    const env = {
      AI: { run: async () => { throw Object.assign(new Error('Too Many Requests'), { status: 429 }); } },
      NVIDIA_API_KEY: 'nvapi-test-only',
      NVIDIA_MODEL: 'nvidia/test-model',
      AI_BILLING_MODE: 'licensed',
      NVIDIA_NIM_ENABLED: 'true',
    };
    const execution = await runTextModel(env, '@cf/test/model', {
      messages: [{ role: 'user', content: 'test prompt' }],
      max_tokens: 256,
      temperature: 0.2,
    });
    assert.equal(execution.provider, 'nvidia');
    assert.equal(execution.model, 'nvidia/test-model');
    assert.equal(execution.result.usage.total_tokens, 18);
    assert.equal(sent.url, 'https://integrate.api.nvidia.com/v1/chat/completions');
    assert.equal(sent.init.headers.Authorization, 'Bearer nvapi-test-only');
    assert.equal(JSON.parse(sent.init.body).model, 'nvidia/test-model');
    assert.equal(JSON.parse(sent.init.body).stream, false);
  } finally {
    globalThis.fetch = previousFetch;
  }
});

test('генерация лендинга переключается на NVIDIA после 429, сохраняя фактический usage и модель', async () => {
  const previousFetch = globalThis.fetch;
  let nvidiaCalls = 0;
  globalThis.fetch = async () => {
    nvidiaCalls++;
    return new Response(JSON.stringify({
      model: 'nvidia/test-model',
      choices: [{ message: { role: 'assistant', content: JSON.stringify(full) } }],
      usage: { prompt_tokens: 120, completion_tokens: 400, total_tokens: 520 },
    }), { status: 200, headers: { 'Content-Type': 'application/json' } });
  };
  try {
    const env = {
      AI: { run: async () => { throw Object.assign(new Error('Daily limit exceeded'), { status: 429 }); } },
      NVIDIA_API_KEY: 'nvapi-test-only',
      NVIDIA_MODEL: 'nvidia/test-model',
      AI_BILLING_MODE: 'licensed',
      NVIDIA_NIM_ENABLED: 'true',
    };
    const res = await worker.fetch(request({ niche: 'кофейня' }), env);
    const body = await res.json();
    assert.equal(res.status, 200);
    assert.equal(body.provider, 'nvidia');
    assert.equal(body.model, 'nvidia/test-model');
    assert.deepEqual(body.usage, { inputTokens: 120, outputTokens: 400, totalTokens: 520 });
    assert.equal(nvidiaCalls, 1);
  } finally {
    globalThis.fetch = previousFetch;
  }
});

test('ошибки Workers AI, не связанные с квотой, не отправляются в NVIDIA', async () => {
  const previousFetch = globalThis.fetch;
  let nvidiaCalls = 0;
  globalThis.fetch = async () => { nvidiaCalls++; throw new Error('unexpected NVIDIA request'); };
  try {
    const env = { AI: { run: async () => { throw Object.assign(new Error('Internal error'), { status: 500 }); } }, NVIDIA_API_KEY: 'nvapi-test-only' };
    await assert.rejects(() => runTextModel(env, '@cf/test/model', { messages: [] }), /Internal error/);
    assert.equal(nvidiaCalls, 0);
  } finally {
    globalThis.fetch = previousFetch;
  }
});


test('бесплатный режим включён по умолчанию и блокирует NVIDIA даже при наличии ключа', async () => {
  assert.equal(isFreeAiMode({}), true);
  assert.equal(isNvidiaFallbackEnabled({ NVIDIA_API_KEY: 'nvapi-test-only', NVIDIA_NIM_ENABLED: 'true' }), false);
  const previousFetch = globalThis.fetch;
  let nvidiaCalls = 0;
  globalThis.fetch = async () => { nvidiaCalls++; throw new Error('NVIDIA must not be called in free mode'); };
  try {
    const env = {
      AI: { run: async () => { throw Object.assign(new Error('Daily free allocation exceeded'), { status: 429 }); } },
      NVIDIA_API_KEY: 'nvapi-test-only',
      NVIDIA_NIM_ENABLED: 'true',
    };
    await assert.rejects(() => runTextModel(env, '@cf/test/model', { messages: [] }), /Daily free allocation exceeded/);
    await assert.rejects(() => runTextModel(env, '@cf/test/model', { messages: [] }, { preferNvidia: true }), /бесплатный режим/);
    assert.equal(nvidiaCalls, 0);
  } finally {
    globalThis.fetch = previousFetch;
  }
});

test('NVIDIA fallback requires explicit non-free billing mode, enable flag and secret', () => {
  assert.equal(isNvidiaFallbackEnabled({ AI_BILLING_MODE: 'licensed', NVIDIA_NIM_ENABLED: 'true', NVIDIA_API_KEY: 'test' }), true);
  assert.equal(isNvidiaFallbackEnabled({ AI_BILLING_MODE: 'free', NVIDIA_NIM_ENABLED: 'true', NVIDIA_API_KEY: 'test' }), false);
  assert.equal(isNvidiaFallbackEnabled({ AI_BILLING_MODE: 'licensed', NVIDIA_API_KEY: 'test' }), false);
  assert.equal(isNvidiaFallbackEnabled({ AI_BILLING_MODE: 'licensed', NVIDIA_NIM_ENABLED: 'true' }), false);
});

test('корневой адрес показывает статус сервиса и доступные API-маршруты', async () => {
  const res = await worker.fetch(new Request('https://w.dev/'));
  const body = await res.json();
  assert.equal(res.status, 200);
  assert.equal(body.ok, true);
  assert.equal(body.status, 'online');
  assert.equal(body.endpoints.health, '/health');
  assert.equal(body.endpoints.generate, 'POST /api/generate-landing');
});

test('health endpoint доступен без Origin и возвращает статус AI Worker', async () => {
  const res = await worker.fetch(new Request('https://w.dev/health'));
  assert.equal(res.status, 200);
  assert.deepEqual(await res.json(), { ok: true, service: 'unique-design-studio-ai', capabilities:{spatialUi:1,designDiagnostics:3,layoutRecovery:1,elementContractRecovery:2,typedRoleRecovery:1} });
});

test('лимит ответа модели — 8192 токена', async () => {
  const env = aiReturning(JSON.stringify(full));
  const res = await worker.fetch(request({ niche: 'кофейня' }), env);
  assert.equal(res.status, 200);
  assert.equal(env.calls[0].max_tokens, MAX_OUTPUT_TOKENS);
  assert.equal(MAX_OUTPUT_TOKENS, 8192);
});

test('оборванный JSON — одна повторная попытка с просьбой ответить короче', async () => {
  const env = aiReturning('{"title":"Заголовок","description":"Опис', JSON.stringify(full));
  const res = await worker.fetch(request({ niche: 'кофейня' }), env);
  const body = await res.json();
  assert.equal(res.status, 200);
  assert.equal(body.attempts, 2);
  assert.equal(env.calls.length, 2);
  assert.match(env.calls[1].messages[0].content, /Ответь короче/);
});

test('после двух неудач — честная ошибка, а не пустая страница; третьей попытки нет', async () => {
  const env = aiReturning(JSON.stringify({ title: 'Только заголовок' }));
  const res = await worker.fetch(request({ niche: 'кофейня' }), env);
  const body = await res.json();
  assert.equal(res.status, 502);
  assert.match(body.error, /неполный результат: нет description, cta, services/);
  assert.equal(env.calls.length, 2);
});

test('проверка обязательных частей ответа', () => {
  assert.deepEqual(missingFields(full), []);
  assert.deepEqual(missingFields(null), ['JSON-объекта']);
  assert.deepEqual(missingFields([]), ['JSON-объекта']);
  assert.deepEqual(missingFields({ ...full, services: [] }), ['services']);
  assert.deepEqual(missingFields({ ...full, title: '  ' }), ['title']);
});

test('частые запросы с одного адреса ограничиваются, даже без привязки Rate Limiting', async () => {
  const req = () => new Request('https://w.dev/api/generate-landing', { headers: { 'CF-Connecting-IP': '203.0.113.7' } });
  const t = 1_000_000;
  for (let i = 0; i < FALLBACK_LIMIT.requests; i++) assert.equal(await allowRequest(req(), {}, t + i), true);
  assert.equal(await allowRequest(req(), {}, t + 100), false, 'лимит исчерпан');
  assert.equal(await allowRequest(req(), {}, t + FALLBACK_LIMIT.windowMs + 200), true, 'через минуту снова можно');
});

test('если привязан AI_RATE_LIMITER — решение принимает он, и отказ возвращает 429 до обращения к модели', async () => {
  const env = { ...aiReturning(JSON.stringify(full)), AI_RATE_LIMITER: { limit: async () => ({ success: false }) } };
  const res = await worker.fetch(request({ niche: 'кофейня' }), env);
  assert.equal(res.status, 429);
  assert.equal(env.calls.length, 0);
});

test('чужой сайт и пустая ниша отклоняются без обращения к модели', async () => {
  const env = aiReturning(JSON.stringify(full));
  assert.equal((await worker.fetch(request({ niche: 'кофейня' }, { origin: 'https://evil.example' }), env)).status, 403);
  assert.equal((await worker.fetch(request({ niche: '' }), env)).status, 400);
  assert.equal(env.calls.length, 0);
});

test('ответ в формате OpenAI (Gemma 4 на Workers AI) разбирается, а не считается пустым', async () => {
  const openai = { choices: [{ message: { role: 'assistant', content: '```json\n' + JSON.stringify(full) + '\n```' } }], usage: { total_tokens: 900 } };
  const env = { AI: { run: async () => openai } };
  const res = await worker.fetch(request({ niche: 'кофейня' }), env);
  assert.equal(res.status, 200);
  assert.equal((await res.json()).landing.title, 'Заголовок');
});

test('текст ответа извлекается из всех известных форматов Workers AI', () => {
  const t = JSON.stringify(full);
  assert.equal(modelOutput({ response: t }), t);
  assert.deepEqual(modelOutput({ response: full }), full);
  assert.equal(modelOutput({ result: { response: t } }), t);
  assert.equal(modelOutput({ choices: [{ message: { content: t } }] }), t);
  assert.equal(modelOutput({ choices: [{ message: { content: [{ type: 'text', text: t }] } }] }), t);
  assert.equal(modelOutput({ choices: [{ text: t }] }), t);
  assert.equal(modelOutput(t), t);
});

test('при неполном ответе ошибка называет ключи ответа модели, но не его содержимое', async () => {
  const env = { AI: { run: async () => ({ choices: [{ message: { content: '{"title":"секрет"}' } }], usage: {} }) } };
  const body = await (await worker.fetch(request({ niche: 'кофейня' }), env)).json();
  assert.match(body.error, /ключи ответа модели: choices, usage/);
  assert.doesNotMatch(body.error, /секрет/);
});

test('бриф идёт одним сообщением, и данные бизнеса стоят в нём текстом, а не теряются', async () => {
  const env = aiReturning(JSON.stringify(full));
  await worker.fetch(request({ niche: 'кофейня', brand: 'Зерно', city: 'Казань' }), env);
  const msgs = env.calls[0].messages;
  assert.equal(msgs.length, 1);
  assert.equal(msgs[0].role, 'user');
  assert.match(msgs[0].content, /Ниша бизнеса клиента: кофейня\.\nНазвание бренда: Зерно\.\nГород: Казань\./);
  assert.match(msgs[0].content, /не для веб-студии/);
});

test('текст не про нишу владельца — повтор, затем честная ошибка', async () => {
  const studio = { title: 'Разработка сайтов', description: 'Веб-дизайн под ключ', cta: 'Обсудить', services: [['Лендинг', 'Сайт']] };
  const env = aiReturning(JSON.stringify(studio));
  const res = await worker.fetch(request({ niche: 'кофейня' }), env);
  assert.equal(res.status, 502);
  assert.match((await res.json()).error, /не про нишу «кофейня»/);
  assert.equal(env.calls.length, 2);
  assert.equal(aboutNiche({ title: 'Свежий кофе' }, 'кофейня'), true);
  assert.equal(aboutNiche({ title: 'Диваны' }, 'магазин мебели'), false);
  assert.equal(aboutNiche({ title: 'x' }, 'СПА'), true, 'короткая ниша не блокирует ответ');
});

test('бренд и ниша в ответе — из ввода владельца, «Не указано» не попадает на сайт', async () => {
  const env = aiReturning(JSON.stringify({ ...full, brand: 'Не указано', niche: 'Веб-дизайн' }));
  const body = await (await worker.fetch(request({ niche: 'кофейня' }), env)).json();
  assert.equal(body.landing.niche, 'кофейня');
  assert.equal(body.landing.brand, '');
  const env2 = aiReturning(JSON.stringify({ ...full, brand: 'Другое' }));
  assert.equal((await (await worker.fetch(request({ niche: 'кофейня', brand: 'Зерно' }), env2)).json()).landing.brand, 'Зерно');
});

const imageRequest = (body, { origin = ORIGIN, from = `10.1.0.${++ip}`, method = 'POST' } = {}) =>
  new Request('https://w.dev/api/generate-image', {
    method,
    headers: { Origin: origin, 'Content-Type': 'application/json', 'CF-Connecting-IP': from },
    body: method === 'GET' ? undefined : JSON.stringify(body),
  });

test('генерация изображения по умолчанию идёт через FLUX.2 klein 4B с размером по пропорции кадра', async () => {
  let called = null;
  const env = { AI: { run: async (model, options) => {
    called = { model, options };
    return { image: 'aGVsbG8=' };
  } } };
  const res = await worker.fetch(imageRequest({ prompt: 'premium coffee product photo', aspect: '4:5' }), env);
  const body = await res.json();
  assert.equal(res.status, 200);
  assert.equal(body.image, 'aGVsbG8=');
  assert.equal(body.mimeType, 'image/jpeg');
  assert.equal(body.model, '@cf/black-forest-labs/flux-2-klein-4b');
  assert.deepEqual([body.width, body.height], [768, 960]);
  assert.equal(called.model, '@cf/black-forest-labs/flux-2-klein-4b');
  // Модель принимает multipart/form-data: проверяем поля формы.
  assert.match(called.options.multipart.contentType, /^multipart\/form-data; boundary=/);
  const form = await new Response(called.options.multipart.body, { headers: { 'Content-Type': called.options.multipart.contentType } }).formData();
  assert.equal(form.get('prompt'), 'premium coffee product photo');
  assert.equal(form.get('width'), '768');
  assert.equal(form.get('height'), '960');
});

test('если FLUX.2 klein не ответил, фото генерирует запасной FLUX.1 schnell', async () => {
  const calls = [];
  const env = { AI: { run: async (model, options) => {
    calls.push(model);
    if (model.includes('klein')) throw new Error('3040: capacity temporarily exceeded');
    return { image: 'c2Nobmw=' };
  } } };
  const body = await (await worker.fetch(imageRequest({ prompt: 'coffee shop interior', aspect: '16:9' }), env)).json();
  assert.equal(body.image, 'c2Nobmw=');
  assert.equal(body.model, '@cf/black-forest-labs/flux-1-schnell');
  assert.deepEqual(calls, ['@cf/black-forest-labs/flux-2-klein-4b', '@cf/black-forest-labs/flux-1-schnell']);
});

test('модель фото можно выбрать явно, неизвестная модель игнорируется', async () => {
  const calls = [];
  const env = { AI: { run: async (model, options) => { calls.push({ model, options }); return { image: 'aGVsbG8=' }; } } };
  await worker.fetch(imageRequest({ prompt: 'photo', model: 'flux-1-schnell' }), env);
  assert.equal(calls[0].model, '@cf/black-forest-labs/flux-1-schnell');
  assert.deepEqual(calls[0].options, { prompt: 'photo', steps: 4 });
  await worker.fetch(imageRequest({ prompt: 'photo', model: '@cf/some/paid-model' }), env);
  assert.equal(calls[1].model, '@cf/black-forest-labs/flux-2-klein-4b');
});

test('генерация изображения отклоняет пустой prompt и не расходует AI', async () => {
  let calls = 0;
  const env = { AI: { run: async () => { calls++; return { image: 'aGVsbG8=' }; } } };
  const res = await worker.fetch(imageRequest({ prompt: '   ' }), env);
  assert.equal(res.status, 400);
  assert.equal(calls, 0);
});

test('генерация изображения защищена Origin и rate limit', async () => {
  let calls = 0;
  const env = {
    AI: { run: async () => { calls++; return { image: 'aGVsbG8=' }; } },
    AI_RATE_LIMITER: { limit: async () => ({ success: false }) },
  };
  assert.equal((await worker.fetch(imageRequest({ prompt: 'coffee' }, { origin: 'https://evil.example' }), env)).status, 403);
  assert.equal((await worker.fetch(imageRequest({ prompt: 'coffee' }), env)).status, 429);
  assert.equal(calls, 0);
});

test('статистика Cloudflare требует секреты и проверяет период без внешнего запроса', async () => {
  const noSecrets = await worker.fetch(new Request('https://w.dev/api/usage', { headers: { Origin: ORIGIN } }), {});
  assert.equal(noSecrets.status, 503);
  const invalidRange = await worker.fetch(new Request('https://w.dev/api/usage?range=all', { headers: { Origin: ORIGIN } }), {
    CF_ANALYTICS_TOKEN: 'test-token',
    CF_ACCOUNT_ID: 'test-account',
  });
  assert.equal(invalidRange.status, 400);
});

test('AI Design Director returns bounded recommendations and allowlisted draft patches', async () => {
  const answer = JSON.stringify({ recommendations: [
    { id: 'hero-copy', title: 'Уточнить первый экран', category: 'conversion', priority: 'high', reason: 'Заголовок общий', action: 'Добавить конкретику', patch: { title: 'Авторские диваны для вашего интерьера', privateNote: 'не пропускать' } },
    ...Array.from({ length: 8 }, (_, i) => ({ id: 'extra-' + i, title: 'Дополнительная рекомендация', priority: 'low' })),
  ] });
  const env = aiReturning(answer);
  const res = await worker.fetch(request({ task: 'design-review', project: { niche: 'диваны', title: 'Диваны', services: [] } }), env);
  const body = await res.json();
  assert.equal(res.status, 200);
  assert.equal(body.review.mode, 'workers-ai');
  assert.equal(body.review.recommendations.length, 6);
  assert.deepEqual(body.review.recommendations[0].patch, { title: 'Авторские диваны для вашего интерьера' });
  assert.equal(body.review.safety.autoApplied, false);
  assert.equal(body.review.safety.requiresApproval, true);
  assert.equal(env.calls[0].max_tokens, 1800);
});

test('AI Design Director rejects unauthorized origins and unavailable AI without calling a model', async () => {
  const blocked = await worker.fetch(request({ task: 'design-review', project: {} }, { origin: 'https://evil.example' }), aiReturning('{}'));
  assert.equal(blocked.status, 403);
  const unavailable = await worker.fetch(request({ task: 'design-review', project: {} }), {});
  assert.equal(unavailable.status, 503);
});

test('AI Design Director reports malformed model output as a gateway error', async () => {
  const res = await worker.fetch(request({ task: 'design-review', project: { niche: 'кофейня' } }), aiReturning('not-json'));
  assert.equal(res.status, 502);
});

test('Worker возвращает модель, попытки и фактические токены всех попыток — для журнала студии', async () => {
  const { usageOf, addUsage } = await import('../worker/ai-utils.js');
  assert.deepEqual(usageOf({ usage: { prompt_tokens: 900, completion_tokens: 2100, total_tokens: 3000 } }), { inputTokens: 900, outputTokens: 2100, totalTokens: 3000 });
  assert.equal(usageOf({ response: 'x' }), null, 'нет usage — нет выдуманных токенов');
  assert.deepEqual(addUsage({ inputTokens: 1, outputTokens: 2, totalTokens: 3 }, { inputTokens: 10, outputTokens: 20, totalTokens: 30 }), { inputTokens: 11, outputTokens: 22, totalTokens: 33 });
  let n = 0;
  const env = { AI: { run: async () => (++n === 1
    ? { choices: [{ message: { content: '{"title":"Только"}' } }], usage: { prompt_tokens: 100, completion_tokens: 50, total_tokens: 150 } }
    : { choices: [{ message: { content: JSON.stringify(full) } }], usage: { prompt_tokens: 120, completion_tokens: 400, total_tokens: 520 } }) } };
  const body = await (await worker.fetch(request({ niche: 'кофейня' }), env)).json();
  assert.equal(body.attempts, 2);
  assert.match(body.model, /gemma/);
  assert.deepEqual(body.usage, { inputTokens: 220, outputTokens: 450, totalTokens: 670 }, 'неудачная попытка тоже учтена');
  assert.equal(typeof body.durationMs, 'number');
});

test('при ошибке генерации Worker тоже сообщает потраченные токены', async () => {
  const env = { AI: { run: async () => ({ choices: [{ message: { content: '{"title":"Только"}' } }], usage: { total_tokens: 80, prompt_tokens: 50, completion_tokens: 30 } }) } };
  const res = await worker.fetch(request({ niche: 'кофейня' }), env);
  const body = await res.json();
  assert.equal(res.status, 502);
  assert.equal(body.usage.totalTokens, 160);
});

test('формат ответа в конце запроса: только поля студии, без 8 больших разделов из задания для внешних AI', async () => {
  const { FORMAT_NOTE, LANDING_FIELDS, EXTRA_SECTIONS } = await import('../worker/ai-utils.js');
  const env = aiReturning(JSON.stringify(full));
  await worker.fetch(request({ niche: 'кофейня', studioPrompt: 'Дополнительно верни: brandStrategy, audienceProfiles, conversionMap.' }), env);
  const content = env.calls[0].messages[0].content;
  assert.ok(content.trimEnd().endsWith(FORMAT_NOTE.trim()), 'формат — последним, после задания студии');
  assert.ok(content.indexOf('ФОРМАТ ОТВЕТА') > content.indexOf('brandStrategy, audienceProfiles'), 'формат главнее и идёт позже');
  for (const f of ['title', 'services', 'seoDescription']) assert.ok(LANDING_FIELDS.includes(f));
  for (const f of ['brandStrategy', 'conversionMap', 'qualityReport']) assert.ok(EXTRA_SECTIONS.includes(f) && !LANDING_FIELDS.includes(f));
});

test('перечень полей Worker совпадает с тем, что читает студия (fromAiLanding)', async () => {
  const { readFileSync } = await import('node:fs');
  const { LANDING_FIELDS } = await import('../worker/ai-utils.js');
  const src = readFileSync(new URL('../src/engine/autopilot.js', import.meta.url), 'utf8');
  const body = src.slice(src.indexOf('export function fromAiLanding'));
  const used = new Set([...body.slice(0, 6000).matchAll(/\bl\.([a-zA-Z]+)/g)].map(m => m[1]).filter(k => !['designArchitecture', 'tier'].includes(k)));
  for (const f of used) {
    if (f === 'faqTitle') continue; // локальная подпись по умолчанию, не поле AI-контракта Worker
    assert.ok(LANDING_FIELDS.includes(f), `студия читает ${f}, а Worker его не просит`);
  }
});

test('статистика today — с 00:00 UTC, когда сбрасывается суточный объём Workers AI', async () => {
  let sent;
  const realFetch = globalThis.fetch;
  globalThis.fetch = async (url, init) => { sent = JSON.parse(init.body); return new Response(JSON.stringify({ data: { viewer: { accounts: [{ aiInferenceAdaptiveGroups: [] }] } } }), { status: 200 }); };
  try {
    const res = await worker.fetch(new Request('https://w.dev/api/usage?range=today', { headers: { Origin: ORIGIN } }), { CF_ANALYTICS_TOKEN: 't', CF_ACCOUNT_ID: 'a' });
    const body = await res.json();
    assert.equal(res.status, 200);
    assert.equal(body.range, 'today');
    assert.match(sent.variables.start, /T00:00:00\.000Z$/, 'начало — полночь UTC');
    assert.equal((await worker.fetch(new Request('https://w.dev/api/usage?range=year', { headers: { Origin: ORIGIN } }), { CF_ANALYTICS_TOKEN: 't', CF_ACCOUNT_ID: 'a' })).status, 400);
  } finally { globalThis.fetch = realFetch; }
});

// Universal AI Gateway по Service Binding: текст идёт через шлюз, прямой Workers AI — запасной путь.
const gatewayReturning = (status, payload, seen) => ({
  fetch: async (url, init) => { seen.push({ url: String(url), init, body: JSON.parse(init.body) }); return new Response(JSON.stringify(payload), { status }); },
});

test('при настроенном шлюзе генерация идёт через него с той же моделью и токеном проекта', async () => {
  const seen = [];
  const env = { ...aiReturning(JSON.stringify(full)), GATEWAY_TOKEN: 'project-token',
    GATEWAY: gatewayReturning(200, { provider: 'groq', model: 'openai/gpt-oss-120b', fallback: true, choices: [{ message: { content: JSON.stringify(full) } }], usage: { prompt_tokens: 10, completion_tokens: 20, total_tokens: 30 } }, seen) };
  const res = await worker.fetch(request({ niche: 'кофейня' }), env);
  const body = await res.json();
  assert.equal(res.status, 200);
  assert.equal(body.provider, 'groq');
  assert.equal(body.route, 'gateway');
  assert.equal(body.gatewayError, undefined);
  assert.equal(body.landing.title, 'Заголовок');
  assert.equal(body.usage.totalTokens, 30);
  assert.equal(env.calls.length, 0, 'прямой Workers AI не вызывается, если шлюз ответил');
  assert.equal(seen[0].init.headers.Authorization, 'Bearer project-token');
  assert.equal(seen[0].body.model, '@cf/google/gemma-4-26b-a4b-it');
  assert.equal(seen[0].body.max_tokens, MAX_OUTPUT_TOKENS);
});

test('если шлюз не ответил, студия вызывает Workers AI напрямую', async () => {
  const seen = [];
  const env = { ...aiReturning(JSON.stringify(full)), GATEWAY_TOKEN: 'project-token',
    GATEWAY: gatewayReturning(503, { error: { code: 'PROVIDER_UNAVAILABLE' } }, seen) };
  const res = await worker.fetch(request({ niche: 'кофейня' }), env);
  const body = await res.json();
  assert.equal(res.status, 200);
  assert.equal(body.provider, 'cloudflare');
  assert.equal(body.route, 'direct');
  assert.ok(body.gatewayError.includes('HTTP 503 (PROVIDER_UNAVAILABLE)'));
  assert.ok(!JSON.stringify(body).includes('project-token'));
  assert.equal(seen.length, 1);
  assert.equal(env.calls.length, 1);
});

test('привязка шлюза без токена проекта не используется', async () => {
  const seen = [];
  const env = { ...aiReturning(JSON.stringify(full)), GATEWAY: gatewayReturning(200, {}, seen) };
  const res = await worker.fetch(request({ niche: 'кофейня' }), env);
  assert.equal(res.status, 200);
  assert.equal(seen.length, 0);
  assert.equal(env.calls.length, 1);
});

test('генерация выключает рассуждения Gemma и на прямом пути, и через шлюз', async () => {
  const direct = aiReturning(JSON.stringify(full));
  await worker.fetch(request({ niche: 'кофейня' }), direct);
  assert.deepEqual(direct.calls[0].chat_template_kwargs, { enable_thinking: false });
  const seen = [];
  const env = { ...aiReturning(JSON.stringify(full)), GATEWAY_TOKEN: 't',
    GATEWAY: { fetch: async (url, init) => { seen.push(JSON.parse(init.body)); return new Response(JSON.stringify({ provider: 'cloudflare', choices: [{ message: { content: JSON.stringify(full) } }] }), { status: 200 }); } } };
  await worker.fetch(request({ niche: 'кофейня' }), env);
  assert.deepEqual(seen[0].chat_template_kwargs, { enable_thinking: false });
});

test('/api/visual-hints переводит нишу и позиции на английский и отбрасывает кириллицу', async () => {
  const answer = { niche: 'specialty coffee shop', setting: 'coffee bar', hero: 'barista at work', avoid: '', items: { 'Авторский раф': 'raf coffee in a glass', 'Эспрессо': 'эспрессо' } };
  const env = aiReturning(JSON.stringify(answer));
  const res = await worker.fetch(new Request('https://w.dev/api/visual-hints', { method: 'POST', headers: { Origin: ORIGIN, 'Content-Type': 'application/json', 'CF-Connecting-IP': '10.9.9.9' },
    body: JSON.stringify({ niche: 'кофейня', items: ['Авторский раф', 'Эспрессо'] }) }), env);
  const body = await res.json();
  assert.equal(res.status, 200);
  assert.equal(body.hints.niche, 'specialty coffee shop');
  assert.deepEqual(body.hints.items, { 'Авторский раф': 'raf coffee in a glass' });
  assert.deepEqual(env.calls[0].chat_template_kwargs, { enable_thinking: false });
});

test('свой промт владельца не дублируется, если он уже встроен в задание студии', async () => {
  const env = aiReturning(JSON.stringify(full));
  await worker.fetch(request({ niche: 'кофейня', studioPrompt: 'Задание студии. SPECIAL_CUSTOM_INSTRUCTION', customPrompt: 'SPECIAL_CUSTOM_INSTRUCTION' }), env);
  assert.equal(env.calls[0].messages[0].content.split('SPECIAL_CUSTOM_INSTRUCTION').length - 1, 1);
});

test('свой промт без задания студии по-прежнему попадает в факты', async () => {
  const env = aiReturning(JSON.stringify(full));
  await worker.fetch(request({ niche: 'кофейня', customPrompt: 'ONLY_IN_CUSTOM' }), env);
  assert.match(env.calls[0].messages[0].content, /Пожелания владельца \(дополнительно\): ONLY_IN_CUSTOM/);
});

test('большой UTF-8 бриф больше прежних 24 КБ принимается в пределах нового лимита', async () => {
  const env = aiReturning(JSON.stringify(full));
  const body = { niche: 'кофейня', studioPrompt: 'я'.repeat(15_000) };
  const encoded = JSON.stringify(body);
  assert.ok(new TextEncoder().encode(encoded).byteLength > 24_000);
  assert.ok(new TextEncoder().encode(encoded).byteLength < 64_000);
  const res = await worker.fetch(request(body), env);
  assert.equal(res.status, 200);
  assert.equal(env.calls.length, 1);
});

test('запрос больше 64 КБ отклоняется по размеру UTF-8 до обращения к AI', async () => {
  const env = aiReturning(JSON.stringify(full));
  const body = { niche: 'кофейня', studioPrompt: 'я'.repeat(33_000) };
  const res = await worker.fetch(request(body), env);
  const payload = await res.json();
  assert.equal(res.status, 413);
  assert.equal(payload.maxBytes, 64_000);
  assert.match(payload.error, /лимит 64000 байт/);
  assert.equal(env.calls.length, 0);
});

test('customPrompt не дублируется Worker, если он уже встроен в studioPrompt', async () => {
  const env = aiReturning(JSON.stringify(full));
  await worker.fetch(request({
    niche: 'кофейня',
    studioPrompt: 'Задание студии. SPECIAL_CUSTOM_INSTRUCTION',
    customPrompt: 'SPECIAL_CUSTOM_INSTRUCTION',
  }), env);
  const prompt = env.calls[0].messages[0].content;
  assert.equal(prompt.split('SPECIAL_CUSTOM_INSTRUCTION').length - 1, 1);
});


test('API запускает staged Content Engine и возвращает объединённые секции с метаданными этапов', async () => {
  const outputs = [
    { title: 'Кофе рядом', description: 'Свежий кофе', cta: 'Выбрать', targetAudience: 'Жители района', mainOffer: 'Кофе', visualDirection: 'Тёплый', strategySummary: 'Локальная кофейня' },
    { aboutTitle: 'О нас', aboutText: 'Готовим кофе.' },
    { servicesTitle: 'Меню', servicesIntro: 'Напитки', services: [['Капучино', 'Кофе с молоком', '']] },
    { advantagesTitle: 'Преимущества', advantages: [['Свежесть', 'Свежая обжарка']], processTitle: 'Заказ', process: [['Выберите напиток', 'Оформите заказ']], faqs: [['Где мы?', 'В центре района']] },
    { contactTitle: 'Контакты', contactText: 'Приходите', seoTitle: 'Кофейня рядом', seoDescription: 'Кофе каждый день' },
  ];
  let calls = 0;
  const env = { AI: { run: async (_model, options) => {
    const value = outputs[calls++];
    return { response: JSON.stringify(value), usage: { prompt_tokens: 5, completion_tokens: 10, total_tokens: 15 } };
  } } };
  const res = await worker.fetch(request({ niche: 'кофейня', contentEngine: 'staged' }), env);
  const body = await res.json();
  assert.equal(res.status, 200);
  assert.equal(body.generation.mode, 'staged');
  assert.equal(body.generation.status, 'completed');
  assert.equal(body.generation.completedStages, 5);
  assert.equal(body.landing.title, 'Кофе рядом');
  assert.deepEqual(body.landing.services, outputs[2].services);
  assert.equal(calls, 5);
});


test('API точечной перегенерации возвращает один раздел и фактический usage', async () => {
  let calls = 0;
  const env = { AI: { run: async (_model, options) => {
    calls++;
    assert.equal(options.max_tokens, 900);
    assert.match(options.messages[0].content, /Текущие данные проекта/);
    return { response: JSON.stringify({ aboutTitle: 'О кофейне', aboutText: 'Готовим кофе каждый день.' }), usage: { prompt_tokens: 12, completion_tokens: 18, total_tokens: 30 } };
  } } };
  const res = await worker.fetch(request({
    niche: 'кофейня', brand: 'Зерно', contentStage: 'about',
    existingLanding: { title: 'Кофе рядом', aboutTitle: 'Старый заголовок', injected: 'ignore' },
    editorialDirection: 'Тёплый тон',
  }), env);
  const body = await res.json();
  assert.equal(res.status, 200);
  assert.equal(body.stage.id, 'about');
  assert.equal(body.stage.status, 'completed');
  assert.deepEqual(body.content, { aboutTitle: 'О кофейне', aboutText: 'Готовим кофе каждый день.' });
  assert.deepEqual(body.usage, { inputTokens: 12, outputTokens: 18, totalTokens: 30 });
  assert.equal(calls, 1);
});

test('API точечной перегенерации отклоняет запрос без текущего объекта проекта', async () => {
  const env = aiReturning(JSON.stringify({ aboutTitle: 'О нас', aboutText: 'Текст' }));
  const res = await worker.fetch(request({ niche: 'кофейня', contentStage: 'about' }), env);
  assert.equal(res.status, 400);
  assert.match((await res.json()).error, /текущий контент проекта/);
  assert.equal(env.calls.length, 0);
});

test('API точечной перегенерации не принимает неизвестный этап', async () => {
  const env = aiReturning(JSON.stringify({ aboutTitle: 'О нас', aboutText: 'Текст' }));
  const res = await worker.fetch(request({ niche: 'кофейня', contentStage: 'unknown', existingLanding: {} }), env);
  assert.equal(res.status, 502);
  assert.match((await res.json()).error, /Неизвестный этап/);
  assert.equal(env.calls.length, 0);
});


test('API AI-редактора возвращает новый текст только для выбранного поля', async () => {
  let calls = 0;
  const env = { AI: { run: async (_model, options) => {
    calls++;
    assert.equal(options.max_tokens, 700);
    assert.match(options.messages[0].content, /Сократи текст/);
    return { response: JSON.stringify({ value: 'Короткий и ясный текст.' }), usage: { prompt_tokens: 8, completion_tokens: 12, total_tokens: 20 } };
  } } };
  const res = await worker.fetch(request({
    niche: 'кофейня', brand: 'Зерно', contentField: 'description', editAction: 'shorten',
    currentValue: 'Очень длинное исходное описание кофейни.',
    existingLanding: { title: 'Кофе рядом', description: 'Очень длинное исходное описание кофейни.' },
  }), env);
  const body = await res.json();
  assert.equal(res.status, 200);
  assert.equal(body.field, 'description');
  assert.equal(body.action, 'shorten');
  assert.equal(body.value, 'Короткий и ясный текст.');
  assert.deepEqual(body.usage, { inputTokens: 8, outputTokens: 12, totalTokens: 20 });
  assert.equal(calls, 1);
});

test('API AI-редактора блокирует массивы, неизвестные поля и команды', async () => {
  const env = aiReturning(JSON.stringify({ value: 'Текст' }));
  const base = { niche: 'кофейня', currentValue: 'Исходный текст', existingLanding: {} };
  const arrayField = await worker.fetch(request({ ...base, contentField: 'services', editAction: 'rewrite' }), env);
  assert.equal(arrayField.status, 502);
  assert.match((await arrayField.json()).error, /нельзя редактировать/);
  const invalidAction = await worker.fetch(request({ ...base, contentField: 'title', editAction: 'translate' }), env);
  assert.equal(invalidAction.status, 502);
  assert.match((await invalidAction.json()).error, /Неизвестная команда/);
  assert.equal(env.calls.length, 0);
});


test('API проверки качества возвращает оценку и ограниченные AI-рекомендации без изменения проекта', async () => {
  const env = { AI: { run: async (_model, options) => {
    assert.equal(options.max_tokens, 1300);
    assert.match(options.messages[0].content, /веб-поиска нет/i);
    return { response: JSON.stringify({ recommendations: [
      { category:'seo', priority:'high', issue:'SEO title слишком общий', recommendation:'Добавьте основную услугу.', field:'seoTitle' },
    ] }), usage:{ prompt_tokens:10, completion_tokens:20, total_tokens:30 } };
  } } };
  const project = { niche:'кофейня', title:'Кофе рядом', description:'Свежий кофе', cta:'Открыть меню' };
  const res = await worker.fetch(request({ niche:'кофейня', contentQualityReview:true, project }), env);
  const body = await res.json();
  assert.equal(res.status, 200);
  assert.ok(body.review.score < 100);
  assert.equal(body.review.recommendations[0].field, 'seoTitle');
  assert.equal(body.review.safety.contentChanged, false);
  assert.equal(body.review.safety.webSearchPerformed, false);
  assert.equal(project.title, 'Кофе рядом');
});

test('API проверки качества требует объект проекта и не вызывает модель без него', async () => {
  const env = aiReturning('{}');
  const res = await worker.fetch(request({ niche:'кофейня', contentQualityReview:true }), env);
  assert.equal(res.status, 400);
  assert.match((await res.json()).error, /объект проекта/);
  assert.equal(env.calls.length, 0);
});

test('по умолчанию лендинг генерируется одним запросом и помечен как завершённый', async () => {
  const env = aiReturning(JSON.stringify(full));
  const body = await (await worker.fetch(request({ niche: 'кофейня', contentEngine: 'auto' }), env)).json();
  assert.equal(env.calls.length, 1);
  assert.deepEqual(body.generation, { mode: 'single', status: 'completed' });
});

test('если одиночный запрос дважды не удался, режим auto спасает результат поэтапным движком', async () => {
  const stageAnswers = [
    { brand: 'Зерно', niche: 'кофейня', title: 'Кофе рядом', description: 'Кофейня у дома', cta: 'Зайти', targetAudience: 'Соседи', mainOffer: 'Кофе', visualDirection: 'Тепло', strategySummary: 'Кофейня у дома' },
    { aboutTitle: 'О нас', aboutText: 'Кофейня у дома.' },
    { servicesTitle: 'Меню', servicesIntro: 'Напитки', services: [['Капучино', 'Кофе с молоком', '']] },
    { advantagesTitle: 'Почему мы', processTitle: 'Как заказать', advantages: [['Свежий кофе', 'Каждый день']], process: [['Выбрать', 'Напиток']], faqs: [['Есть ли выпечка?', 'Да']] },
    { contactTitle: 'Контакты', contactText: 'Ждём вас', assumptions: [], marketResearch: '', researchSources: [], segments: [], objections: [], triggers: [], keywords: ['кофейня'], competitors: [], seoTitle: 'Кофейня', seoDescription: 'Кофе', imagePrompts: [] },
  ];
  const env = aiReturning('{"oops":', '{"oops":', ...stageAnswers.map(answer => JSON.stringify(answer)));
  const res = await worker.fetch(request({ niche: 'кофейня', contentEngine: 'auto' }), env);
  const body = await res.json();
  assert.equal(res.status, 200);
  assert.equal(body.generation.mode, 'staged');
  assert.equal(body.generation.status, 'completed');
  assert.equal(body.landing.title, 'Кофе рядом');
  assert.equal(env.calls.length, 7);
});

test('без режима auto неудачный одиночный запрос не запускает поэтапный движок', async () => {
  const env = aiReturning('{"oops":');
  const res = await worker.fetch(request({ niche: 'кофейня' }), env);
  assert.equal(res.status, 502);
  assert.equal(env.calls.length, 2);
});

test('фото ограничены отдельным счётчиком: 11 кадров подряд проходят, общий лимит 6 не мешает', async () => {
  const { allowRequest, IMAGE_LIMIT, FALLBACK_LIMIT } = await import('../worker/ai-utils.js');
  const req = new Request('https://w.dev/api/generate-image', { headers: { 'CF-Connecting-IP': '10.77.0.1' } });
  const now = Date.now();
  for (let i = 0; i < 11; i++) assert.equal(await allowRequest(req, {}, now + i, IMAGE_LIMIT), true, 'кадр ' + (i + 1));
  for (let i = 0; i < FALLBACK_LIMIT.requests; i++) assert.equal(await allowRequest(req, {}, now + i), true, 'текстовый запрос ' + (i + 1));
  assert.equal(await allowRequest(req, {}, now + 10), false);
});

test('/api/visual-hints возвращает до 8 сцен галереи латиницей', async () => {
  const answer = { niche: 'pottery workshop', setting: 'studio', hero: 'wheel', avoid: '', items: {}, gallery: ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h', 'i', 'кириллица'] };
  const env = aiReturning(JSON.stringify(answer));
  const res = await worker.fetch(new Request('https://w.dev/api/visual-hints', { method: 'POST', headers: { Origin: ORIGIN, 'Content-Type': 'application/json', 'CF-Connecting-IP': '10.9.9.8' },
    body: JSON.stringify({ niche: 'гончарная мастерская', items: [] }) }), env);
  const body = await res.json();
  assert.deepEqual(body.hints.gallery, ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h']);
});

test('AI composition uses the existing model route and validates content references',async()=>{
 const composition={sections:[{id:'intro',purpose:'Intro',elements:[{role:'heading',contentKey:'title',column:1,span:12,row:1,mobileOrder:1}]}]};
 const env=aiReturning(JSON.stringify(composition));
 const res=await worker.fetch(request({task:'ai-composition',brief:{content:{title:'Example'}}}),env);
 assert.equal(res.status,200);
 assert.equal((await res.json()).composition.sections[0].id,'intro');
 assert.equal(env.calls.length,1);
 const invalid=await worker.fetch(request({task:'ai-composition',brief:{content:{other:'Example'}}}),aiReturning(JSON.stringify(composition)));
 assert.equal(invalid.status,502);
});
test('AI composition rejects empty brief before model invocation',async()=>{
 const env=aiReturning('{}');
 const res=await worker.fetch(request({task:'ai-composition',brief:{content:{}}}),env);
 assert.equal(res.status,400);
 assert.equal(env.calls.length,0);
});

test('AI composition retries missing required content with validation feedback',async()=>{
 const initial={sections:[{id:'intro',purpose:'Intro',elements:[{role:'heading',contentKey:'title',column:1,span:12,row:1,mobileOrder:1}]}]};
 const corrected=structuredClone(initial);
 corrected.sections[0].elements.push({role:'text',contentKey:'description',column:1,span:12,row:2,mobileOrder:2});
 const env=aiReturning(JSON.stringify(initial),JSON.stringify(corrected));
 const res=await worker.fetch(request({task:'ai-composition',brief:{content:{title:'Example',description:'Offer'},requiredKeys:['title','description']}}),env);
 assert.equal(res.status,200);
 assert.equal((await res.json()).attempts,2);
 assert.equal(env.calls.length,2);
});
test('AI composition rejects unknown required keys without spending model calls',async()=>{
 const env=aiReturning('{}');
 const res=await worker.fetch(request({task:'ai-composition',brief:{content:{title:'Example'},requiredKeys:['missing']}}),env);
 assert.equal(res.status,400);
 assert.equal(env.calls.length,0);
});

test('AI design pipeline coordinates three model calls',async()=>{
 const direction={concept:'Original',audience:'Readers',visualLanguage:'Grid',typography:'Clear',colorStrategy:'Contrast',imagery:'Vector',motion:'Static',goals:['Explain']};
 const ux={sections:[{id:'intro',purpose:'Offer',journey:'Discover',mobilePriority:'Title',contentKeys:['title']}]};
 const ui={sections:[{id:'intro',purpose:'Offer',elements:[{role:'heading',contentKey:'title',column:1,span:12,row:1,mobileOrder:1}]}]};
 const env=aiReturning(...[direction,ux,ui].map(v=>JSON.stringify(v)));
 const res=await worker.fetch(request({task:'ai-design-pipeline',brief:{content:{title:'Offer'},requiredKeys:['title']}}),env);
 assert.equal(res.status,200);const body=await res.json();assert.deepEqual(body.design.stages,['creative','ux','ui']);assert.equal(body.usage.length,3);assert.equal(env.calls.length,3);
});
test('Worker AI pipeline realizes spatial art direction through the actual endpoint',async()=>{
 const direction={concept:'Original',audience:'Readers',visualLanguage:'Sculptural',typography:'Clear',colorStrategy:'Contrast',imagery:'Vector',motion:'Static',goals:['Explain'],spatialIntent:{mode:'contour',rationale:'Emphasize the product action'}};
 const ux={sections:[{id:'intro',purpose:'Offer',journey:'Discover',mobilePriority:'Title',contentKeys:['title','cta']}]};
 const ui={sections:[{id:'intro',purpose:'Offer',elements:[
  {role:'heading',contentKey:'title',column:1,span:12,row:1,mobileOrder:1,style:{spatial:{type:'extrusion',depth:4}}},
  {role:'action',contentKey:'cta',column:1,span:12,row:2,mobileOrder:2,style:{spatial:{type:'surface',depth:5,contour:[[0,18],[18,0],[86,0],[100,14],[100,80],[80,100],[10,100],[0,90]]}}}
 ]}]};
 const env=aiReturning(...[direction,ux,ui].map(v=>JSON.stringify(v)));
 const response=await worker.fetch(request({task:'ai-design-pipeline',maxCalls:3,brief:{content:{title:'Offer',cta:{role:'action',label:'Explore'}},requiredKeys:['title','cta']}}),env);
 const body=await response.json();
 assert.equal(response.status,200);assert.equal(body.design.source,'ai');
 assert.equal(body.design.spatialIntent.applied,true);
 assert.deepEqual(body.design.spatialUi,{surfaces:1,extrusions:1,contours:1});
 assert.equal(body.design.composition.sections[0].elements[1].style.spatial.contour.length,8);
 assert.equal(env.calls.length,3);assert.equal(body.budget.used,3);

 // The studio's public generator consumes the same Worker route and renders
 // the numeric styles without any manual edit or a second styling request.
 const {generateAiPreview}=await import('../src/engine/index.js');
 const clientUx=structuredClone(ux);clientUx.sections[0].contentKeys.push('description');
 const clientUi=structuredClone(ui);clientUi.sections[0].elements.push({role:'text',contentKey:'description',column:1,span:12,row:3,mobileOrder:3});
 const clientEnv=aiReturning(...[direction,clientUx,clientUi].map(v=>JSON.stringify(v)));
 const preview=await generateAiPreview({brand:'Test',niche:'Industrial sculpture',title:'Offer',description:'Original work',cta:'Explore',ctaUrl:'#contacts'},{
  endpoint:'https://w.dev/api/generate-landing',pipeline:true,maxCalls:3,
  fetch:async(_,init)=>worker.fetch(request(JSON.parse(init.body)),clientEnv)
 });
 assert.equal(preview.source,'ai');
 assert.deepEqual(preview.spatialUi,{surfaces:3,extrusions:1,contours:1});
 assert.match(preview.html,/data-ai-spatial-contour="true"/);
 assert.match(preview.html,/data-ai-spatial-ui="extrusion"/);
 assert.match(preview.html,/<a href="#contacts">Explore<\/a>/);
 assert.equal(clientEnv.calls.length,3);assert.equal(preview.budget.used,3);
});
test('AI design pipeline rejects invalid brief before model calls',async()=>{
 const env=aiReturning('{}');const res=await worker.fetch(request({task:'ai-design-pipeline',brief:{content:{title:'Offer'},requiredKeys:['missing']}}),env);
 assert.equal(res.status,400);assert.equal(env.calls.length,0);
});

const designRequest = { task:'ai-design-pipeline', brief:{content:{title:'Offer'},requiredKeys:['title']} };
const directRequest = { ...designRequest, task:'ai-composition' };
const directionReply = JSON.stringify({concept:'Original',audience:'Readers',visualLanguage:'Grid',typography:'Clear',colorStrategy:'Contrast',imagery:'Vector',motion:'Static',goals:['Explain']});
const uxReply = JSON.stringify({sections:[{id:'intro',purpose:'Offer',journey:'Discover',mobilePriority:'Title',contentKeys:['title']}]});
const uiReply = JSON.stringify({sections:[{id:'intro',purpose:'Offer',elements:[{role:'heading',contentKey:'title',column:1,span:12,row:1,mobileOrder:1}]}]});

test('comparison provider failure after two calls with a 16-call budget reports creative, not ranking', async()=>{
 const env=aiReturning('not JSON','not JSON');
 const response=await worker.fetch(request({...designRequest,compare:true,variantCount:2,maxCalls:16}),env);
 const body=await response.json();
 assert.equal(response.status,502);assert.equal(body.stage,'creative');assert.equal(body.failureKind,'response-unavailable');
 assert.equal(body.budget.used,2);assert.equal(body.budget.remaining,14);assert.equal(body.budget.blocked,false);
 assert.deepEqual(body.usage.map(item=>item.stage),['creative','creative']);
 assert.equal(body.errors,undefined);assert.equal(body.design,undefined);
});
test('comparison recovers two rejected creative contracts without raising the 16-call budget', async()=>{
 const env=aiReturning('{}','{}',directionReply,uxReply,uiReply);
 const response=await worker.fetch(request({...designRequest,compare:true,variantCount:2,maxCalls:16}),env);
 const body=await response.json();
 assert.equal(response.status,200);assert.equal(body.design.source,'ai');assert.equal(body.design.variant,3);
 assert.equal(body.budget.used,5);assert.equal(body.budget.limit,16);assert.equal(body.budget.blocked,false);
 assert.deepEqual(body.usage.map(item=>item.stage),['creative','creative','creative','ux','ui']);
});

test('Worker preserves a validated UI layout with malformed optional decoration and reports the omission',async()=>{
 const broken=JSON.parse(uiReply);
 broken.sections[0].elements[0].style={spatial:{type:'extrusion',depth:99}};
 const env=aiReturning(directionReply,uxReply,JSON.stringify(broken));
 const response=await worker.fetch(request({...designRequest,maxCalls:3}),env);
 const body=await response.json();
 assert.equal(response.status,200);
 assert.equal(body.design.source,'ai');
 assert.deepEqual(body.design.spatialUi,{surfaces:0,extrusions:1,contours:0});
 assert.ok(body.design.warnings.includes('invalid spatial decoration omitted'));
 assert.equal(body.design.composition.sections[0].elements[0].style.spatial.type,'extrusion');
 assert.ok(body.design.composition.sections[0].elements[0].style.spatial.depth<99);
 assert.equal(body.budget.used,3);
 assert.equal(env.calls.length,3);
});

test('failed Worker design exposes bounded stage and reason to the client without model data',async()=>{
 const {generateAiPreview}=await import('../src/engine/index.js');
 const planned=JSON.parse(uxReply);planned.sections[0].contentKeys.push('description','cta');
 const invalid=JSON.parse(uiReply);invalid.sections[0].purpose='';
 invalid.sections[0].elements.push({role:'text',contentKey:'description',column:1,span:12,row:2,mobileOrder:2},{role:'action',contentKey:'cta',column:1,span:12,row:2,mobileOrder:3});
 const env=aiReturning(directionReply,JSON.stringify(planned),JSON.stringify(invalid),JSON.stringify(invalid));
 let payload;
 const preview=await generateAiPreview({brand:'Test',niche:'Sculpture',title:'Offer',description:'Original work',cta:'Explore',ctaUrl:'#contacts'},{pipeline:true,maxCalls:4,endpoint:'https://w.dev/api/generate-landing',fetch:async(_,init)=>{
  const res=await worker.fetch(request(JSON.parse(init.body)),env);payload=await res.clone().json();return res;
 }});
 assert.equal(preview.source,'unavailable');
 assert.equal(preview.failureStage,'ui');
 assert.equal(preview.failureKind,'invalid-layout');
 assert.deepEqual(preview.failureDetails,['section-metadata']);
 assert.equal(preview.budget.used,4);
 assert.deepEqual(preview.stageUsage.map(x=>x.stage),['creative','ux','ui','ui']);
 assert.equal(payload.failureKind,'invalid-layout');
 assert.deepEqual(payload.failureDetails,['section-metadata']);
 assert.equal(payload.errors,undefined);
 assert.equal(payload.design,undefined);
 // A third-party endpoint cannot inject arbitrary diagnostic text into the UI.
 const unknown=await generateAiPreview({brand:'Test',niche:'Sculpture',title:'Offer'},{pipeline:true,maxCalls:4,endpoint:'https://w.dev/api/generate-landing',fetch:async()=>new Response(JSON.stringify({stage:'<script>bad</script>',failureKind:'arbitrary provider output',failureDetails:['grid-conflict','<script>bad</script>','grid-conflict'],budget:{used:4,limit:4}}),{status:502})});
 assert.equal(unknown.failureStage,undefined);assert.equal(unknown.failureKind,undefined);assert.deepEqual(unknown.failureDetails,['grid-conflict']);
});

test('Worker and client accept repaired numeric layout with original spatial effect in three calls',async()=>{
 const {generateAiPreview}=await import('../src/engine/index.js');
 const plan=JSON.parse(uxReply);plan.sections[0].contentKeys.push('description','cta');
 const creative=JSON.parse(directionReply);creative.spatialIntent={mode:'relief',rationale:'Product emphasis'};
 const model=JSON.parse(uiReply);
 model.sections[0].elements[0].style={fontSize:'42px',spatial:{type:'extrusion',depth:5}};
 model.sections[0].elements.push({role:'text',contentKey:'description',column:1,span:7,row:2,mobileOrder:2,style:{lineHeight:1.5}}, {role:'action',contentKey:'cta',column:7,span:5,row:2,mobileOrder:2,style:{spatial:{type:'surface',depth:4}}});
 const env=aiReturning(...[creative,plan,model].map(v=>JSON.stringify(v)));
 const preview=await generateAiPreview({brand:'Test',niche:'Sculpture',title:'Offer',description:'Original work',cta:'Explore',ctaUrl:'#contacts'},{pipeline:true,maxCalls:4,endpoint:'https://w.dev/api/generate-landing',fetch:async(_,init)=>worker.fetch(request(JSON.parse(init.body)),env)});
 assert.equal(preview.source,'ai');assert.equal(preview.budget.used,3);assert.equal(env.calls.length,3);
 assert.deepEqual(preview.spatialUi,{surfaces:3,extrusions:1,contours:0});assert.ok(preview.warnings.includes('numeric layout repaired'));
 assert.match(preview.html,/data-ai-spatial-ui="surface"/);assert.match(preview.html,/<a href="#contacts">Explore<\/a>/);
 assert.deepEqual(preview.composition.sections[0].elements.map(e=>[e.column,e.span,e.row,e.mobileOrder]),[[1,12,1,1],[1,7,2,2],[8,5,2,3]]);
});

test('Worker and client accept explicit alternative notation without altering links or headings',async()=>{
 const {generateAiPreview}=await import('../src/engine/index.js');
 const plan=JSON.parse(uxReply);plan.sections[0].contentKeys.push('description','cta');
 const creative=JSON.parse(directionReply);creative.spatialIntent={mode:'relief',rationale:'Product emphasis'};
 const model={sections:[{id:'intro',purpose:'Offer',elements:[
  {type:'h1',contentKey:'Offer',grid:{column:1,span:12,row:1,mobileOrder:1},style:{spatial:{type:'extrusion',depth:5}}},
  {role:'paragraph',content_key:'description',column:1,span:7,row:2,mobileOrder:2},
  {role:'button',key:'cta',column:8,span:5,row:2,mobileOrder:3,style:{spatial:{type:'surface',depth:4}}}
 ]}]};
 const env=aiReturning(...[creative,plan,model].map(v=>JSON.stringify(v)));
 const project={brand:'Test',niche:'Sculpture',title:'Offer',description:'Original work',cta:'Explore',ctaUrl:'#contacts'};
 const options={pipeline:true,maxCalls:4,endpoint:'https://w.dev/api/generate-landing'};
 const preview=await generateAiPreview(project,{...options,fetch:async(_,init)=>worker.fetch(request(JSON.parse(init.body)),env)});
 assert.equal(preview.source,'ai');assert.equal(preview.budget.used,3);
 assert.deepEqual(preview.spatialUi,{surfaces:3,extrusions:1,contours:0});
 assert.ok(preview.warnings.includes('element notation repaired'));assert.match(preview.html,/<a href="#contacts">Explore<\/a>/);
 const bad=structuredClone(model);bad.sections[0].elements[2].role='script';
 const failEnv=aiReturning(...[creative,plan,bad,bad].map(v=>JSON.stringify(v)));
 const failed=await generateAiPreview(project,{...options,fetch:async(_,init)=>worker.fetch(request(JSON.parse(init.body)),failEnv)});
 assert.equal(failed.failureKind,'invalid-layout');assert.equal(failed.budget.used,4);
 assert.deepEqual(failed.failureDetails,['element-placement','element-role']);
});

test('Worker fixes valid-JSON role mismatch from typed brief and preserves native HTML in three calls',async()=>{
 const {generateAiPreview}=await import('../src/engine/index.js');
 const plan=JSON.parse(uxReply);plan.sections[0].contentKeys.push('description','cta');
 const creative=JSON.parse(directionReply);creative.spatialIntent={mode:'relief',rationale:'Product emphasis'};
 const model={sections:[{id:'intro',purpose:'Offer',elements:[
  {role:'text',contentKey:'title',column:1,span:12,row:1,mobileOrder:1,style:{spatial:{type:'extrusion',depth:5}}},
  {role:'action',contentKey:'description',column:1,span:7,row:2,mobileOrder:2},
  {role:'heading',contentKey:'cta',column:8,span:5,row:2,mobileOrder:3,style:{spatial:{type:'surface',depth:4,tiltX:3}}}
 ]}]};
 const env=aiReturning(...[creative,plan,model].map(v=>JSON.stringify(v)));
 const preview=await generateAiPreview({brand:'Test',niche:'Sculpture',title:'Offer',description:'Original work',cta:'Explore',ctaUrl:'#contacts'},{pipeline:true,maxCalls:4,endpoint:'https://w.dev/api/generate-landing',fetch:async(_,init)=>worker.fetch(request(JSON.parse(init.body)),env)});
 assert.equal(preview.source,'ai');assert.equal(preview.budget.used,3);
 assert.deepEqual(preview.spatialUi,{surfaces:3,extrusions:1,contours:0});
 assert.deepEqual(preview.warnings,['content role repaired']);
 assert.match(preview.html,/<a href="#contacts">Explore<\/a>/);
 assert.deepEqual(preview.composition.sections[0].elements.map(e=>[e.role,e.contentKey]),[['heading','title'],['text','description'],['action','cta']]);
});

test('design budgets reject malformed limits and avoid starting an unaffordable variant', async () => {
  const env = aiReturning('{}');
  for (const [body, ceiling] of [[designRequest,45],[directRequest,2]]) {
    for (const maxCalls of [null, -1, 0.5, '1', ceiling + 1]) {
      const response = await worker.fetch(request({...body, maxCalls}), env);
      assert.equal(response.status, 400);
    }
    const zero = await worker.fetch(request({...body, maxCalls:0}), env);
    assert.equal(zero.status, 429);
    assert.equal((await zero.json()).code, 'call_budget_exhausted');
  }
  const short = await worker.fetch(request({...designRequest,maxCalls:2}), env);
  assert.equal(short.status, 429);
  assert.deepEqual((await short.json()).budget, {limit:2,used:0,remaining:2,blocked:true});
  assert.equal(env.calls.length, 0);
});

test('one budget covers variant ranking, extra attempts and concurrent optional assets', async () => {
  const svg = JSON.stringify({width:100,height:100,shapes:[{type:'circle',cx:50,cy:50,r:20,fill:'#123456'}]});
  const env = aiReturning(directionReply,uxReply,uiReply,directionReply,uxReply,uiReply,svg);
  const response = await worker.fetch(request({...designRequest, maxCalls:7, compare:true, svg:true, motion:true, scene:true}),env);
  const body = await response.json();
  assert.equal(response.status, 200);
  assert.equal(env.calls.length, 7);
  assert.deepEqual(body.budget, {limit:7,used:7,remaining:0,blocked:true});
  assert.deepEqual(body.usage.map(item => item.stage), ['creative','ux','ui','creative','ux','ui','svg']);
  assert.equal(body.design.ranking.length, 1);
  assert.equal(body.design.assets.graphic.source, 'ai');
  assert.equal(body.design.assets.animation.source, 'unavailable');
  assert.equal(body.design.assets.spatial.source, 'procedural');
  assert.ok(body.design.assets.spatial.scene.objects.length>0);
});

test('composition aggregates usage for rejected and accepted UI attempts, checking content roles', async () => {
  const invalid = uiReply.replace('"heading"', '"image"');
  const env = {AI:{run:async (_,options) => ({
    response: options.temperature > 0.5 ? invalid : uiReply,
    usage:{prompt_tokens:2, completion_tokens:1},
  })}};
  const response = await worker.fetch(request(directRequest), env);
  const body = await response.json();
  assert.equal(response.status, 200);
  assert.equal(body.attempts, 2);
  assert.deepEqual(body.budget, {limit:2,used:2,remaining:0,blocked:false});
  assert.deepEqual(body.usage, {inputTokens:4,outputTokens:2,totalTokens:6});
  assert.deepEqual(body.stageUsage.map(item => item.usage.totalTokens), [3,3]);
  const failure = await worker.fetch(request({...directRequest,maxCalls:1}),env);
  assert.equal(failure.status, 429);
  assert.equal((await failure.json()).usage.totalTokens, 3);
});

test('gateway and direct fallback consume separate calls and never exceed maxCalls', async () => {
  for (const maxCalls of [1,2]) {
    const seen = [];
    const env = {...aiReturning(uiReply), GATEWAY_TOKEN:'mock', GATEWAY:gatewayReturning(503, {}, seen)};
    const response = await worker.fetch(request({...directRequest,maxCalls}),env);
    const body = await response.json();
    assert.equal(response.status, maxCalls === 1 ? 429 : 200);
    assert.equal(seen.length, 1);
    assert.equal(env.calls.length, maxCalls - 1);
    assert.equal(body.budget.used, maxCalls);
    assert.deepEqual(body.stageUsage.map(item => item.provider), ['gateway','cloudflare'].slice(0,maxCalls));
  }
});

test('a quota fallback cannot bypass the last call allocation', async () => {
  const previous = globalThis.fetch;
  let external = 0;
  globalThis.fetch = async () => { external++; throw Error('unexpected fallback'); };
  try {
    const env = {...aiReturning(new Error('429')), AI_BILLING_MODE:'paid', NVIDIA_NIM_ENABLED:'true', NVIDIA_API_KEY:'mock'};
    const response = await worker.fetch(request({...directRequest,maxCalls:1}),env);
    assert.equal(response.status, 429);
    assert.equal((await response.json()).budget.used, 1);
    assert.equal(external, 0);
  } finally { globalThis.fetch = previous; }
});

test('cancellation before or during a design dispatch prevents retries and drops late results', {timeout:2000}, async () => {
  for (const input of [directRequest,designRequest]) {
    for (const route of ['pre','gateway','binding']) {
      const controller = new AbortController();
      const req = new Request(request(input), {signal:controller.signal});
      const calls = [];
      const never = name => {
        calls.push(name);
        controller.abort();
        return new Promise(() => {});
      };
      const env = {AI:{run:() => never('binding')}};
      if (route === 'gateway') {
        env.GATEWAY_TOKEN = 'mock';
        env.GATEWAY = {fetch: (_,init) => {
          assert.equal(init.signal, req.signal);
          return never('gateway');
        }};
      }
      if (route === 'pre') controller.abort();
      const response = await worker.fetch(req,env);
      const body = await response.json();
      assert.equal(response.status, 499);
      assert.equal(body.code, 'cancelled');
      assert.deepEqual(calls, route === 'pre' ? [] : [route]);
      assert.equal(body.budget.used, calls.length);
      assert.ok(!body.design && !body.composition);
    }
  }
});

test('Worker batches two omitted sections in one metered UI repair and enforces the dispatch limit',async()=>{
 const content={title:'Saved headline',facts:'Facts',hours:'Hours'};
 const brief={content,requiredKeys:Object.keys(content)};
 const ux=JSON.parse(uxReply);
 const patch={sections:[]};
 for(const id of ['facts','hours']){
  ux.sections.push({id,purpose:id,journey:'Read',mobilePriority:id,contentKeys:[id]});
  patch.sections.push({id,purpose:id,elements:[{role:'text',contentKey:id,column:2,span:9,row:1,mobileOrder:1}]});
 }
 for(const maxCalls of [3,4]){
  const env=aiReturning(directionReply,JSON.stringify(ux),uiReply,JSON.stringify(patch));
  const response=await worker.fetch(request({...designRequest,brief,maxCalls}),env);
  const body=await response.json();
  assert.equal(env.calls.length,maxCalls);
  assert.equal(body.budget.used,maxCalls);
  assert.equal(body.usage.length,maxCalls);
  if(maxCalls===3){
   assert.equal(response.status,429);
   assert.equal(body.code,'call_budget_exhausted');
   assert.equal(body.design,undefined);
   continue;
  }
  assert.equal(response.status,200);
  assert.equal(env.calls[2].max_tokens,MAX_OUTPUT_TOKENS);
  assert.equal(env.calls[3].max_tokens,1024);
  assert.equal(body.usage[3].outputTokenLimit,1024);
  assert.equal(body.usage[2].outputTokenLimit,MAX_OUTPUT_TOKENS);
  assert.doesNotMatch(env.calls[3].messages[0].content,/Saved headline/);
  assert.deepEqual(body.design.composition.sections.map(s=>s.id),['intro','facts','hours']);
 }
});

test('direct AI composition enforces validated flat intent and retains strict spatial input checks',async()=>{
 const task={...directRequest,brief:{...directRequest.brief,creativeDirection:{spatialIntent:{mode:'flat',rationale:'Dense text'}}}};
 const reply=JSON.parse(uiReply);
 const element=reply.sections[0].elements[0];
 element.style={fontSize:42,spatial:{type:'extrusion',depth:4}};
 const valid=JSON.stringify(reply);
 element.style.spatial.depth=200;
 const env=aiReturning(JSON.stringify(reply),valid);
 const response=await worker.fetch(request(task),env);
 const body=await response.json();
 assert.equal(response.status,200);
 assert.equal(body.budget.used,2);
 assert.equal(body.spatialUi.extrusions,0);
 assert.equal(body.composition.sections[0].elements[0].style.fontSize,42);
});

test('invalid editor comparison size does not expand the provider budget', async () => {
  const env = aiReturning(directionReply);
  const response = await worker.fetch(request({...designRequest, compare:true, variantCount:'2'}), env);
  assert.equal(response.status,400);
  assert.equal(env.calls.length,0);
});

test('maximum profile adds stage requirements, limits dispatches and preserves legacy API',async()=>{
 const env=aiReturning(directionReply,uxReply,uiReply);
 const over=await worker.fetch(request({...designRequest,qualityProfile:'maximum',maxCalls:25}),env);
 assert.equal(over.status,400);assert.equal((await over.json()).maxAllowed,24);
 const invalid=await worker.fetch(request({...designRequest,qualityProfile:'invented'}),env);
 assert.equal(invalid.status,400);assert.equal(env.calls.length,0);
 const res=await worker.fetch(request({...designRequest,qualityProfile:'maximum'}),env);
 const body=await res.json();
 assert.equal(res.status,200);assert.equal(body.budget.limit,24);assert.equal(body.budget.used,3);
 assert.equal(env.calls.length,3);
 assert.ok(env.calls.every(call=>JSON.stringify(call).includes('MAXIMUM QUALITY')));
 const legacyEnv=aiReturning(directionReply,uxReply,uiReply);
 const legacy=await worker.fetch(request({...designRequest,maxCalls:25}),legacyEnv);
 assert.equal(legacy.status,200);assert.equal((await legacy.json()).budget.limit,25);
 assert.ok(legacyEnv.calls.every(call=>!JSON.stringify(call).includes('MAXIMUM QUALITY')));
});

test('UX recovery uses existing maximum cap and reserves the final UI call',async()=>{
 for(const maxCalls of [3,4,24]){
  const env=aiReturning(directionReply,'{"sections":[]}',uxReply,uiReply);
  const response=await worker.fetch(request({...designRequest,maxCalls,qualityProfile:'maximum'}),env);
  const body=await response.json();
  assert.equal(response.status,maxCalls===3?429:200);
  assert.equal(body.budget.used,maxCalls===3?2:4);
  assert.equal(env.calls.length,body.budget.used);
  assert.deepEqual(body.usage.map(x=>x.stage),maxCalls===3?['creative','ux']:['creative','ux','ux','ui']);
  if(maxCalls!==3)assert.ok(body.design.warnings.includes('UX contract corrected'));
 }
});
test('UX invalid JSON is retried once, and client exposes safe exact contract codes',async()=>{
 const env=aiReturning(directionReply,'not JSON',uxReply,uiReply);
 const response=await worker.fetch(request({...designRequest,maxCalls:4}),env);
 assert.equal(response.status,200);assert.equal((await response.json()).budget.used,4);
 const {generateAiPreview}=await import('../src/engine/index.js');
 const bad=aiReturning(directionReply,'{"sections":[]}','{"sections":[]}');
 const preview=await generateAiPreview({brand:'Test',niche:'Sculpture',title:'Offer'},{pipeline:true,maxCalls:4,endpoint:'https://w.dev/api/generate-landing',fetch:async(_,init)=>worker.fetch(request(JSON.parse(init.body)),bad)});
 assert.equal(preview.source,'unavailable');assert.equal(preview.failureStage,'ux');assert.equal(preview.failureKind,'stage-response');
 assert.deepEqual(preview.failureDetails,['ux-sections']);assert.equal(preview.budget.used,3);
});

test('visual hints returns one bounded optional photo direction without an extra inference',async()=>{
 const answer={niche:'car service',setting:'brick workshop',hero:'mechanic inspecting suspension',items:{},gallery:[],photography:{light:'soft amber side light',heroFraming:'low diagonal view',heroLens:50,serviceLens:999,serviceBackground:'x'.repeat(160),colorMood:'кириллица',unexpected:'ignore'}};
 const env=aiReturning(JSON.stringify(answer));
 const res=await worker.fetch(new Request('https://w.dev/api/visual-hints',{method:'POST',headers:{Origin:ORIGIN,'Content-Type':'application/json','CF-Connecting-IP':'10.9.9.17'},body:JSON.stringify({niche:'автосервис',artDirection:'Matte graphite, warm brass'})}),env);
 const body=await res.json();
 assert.equal(res.status,200);assert.equal(env.calls.length,1);assert.equal(env.calls[0].max_tokens,1300);
 assert.match(env.calls[0].messages[0].content,/Matte graphite, warm brass/);
 assert.deepEqual(body.hints.photography,{light:'soft amber side light',heroFraming:'low diagonal view',serviceBackground:'x'.repeat(120),heroLens:50});
});
