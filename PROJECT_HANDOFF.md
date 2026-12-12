# UNIQUE DESIGN STUDIO — PROJECT HANDOFF

> Живой паспорт проекта для продолжения разработки в ChatGPT, Claude и других инструментах.
> Архитектурное описание и статус задач редактируются разработчиком; блок Git автоматически обновляется после push.

## Текущее состояние

- Основная ветка: `main`.
- Prompt Manager включён в `main`: PR #192 объединён 20 ноября 2026 года (commit `8be03a5`). Включены E2E-проверки пяти модулей, версионирования, отката, JSON import/export, защиты от повреждённого JSON и мобильной раскладки.
- PR #193 (обновление handoff и дорожной карты) объединён в `main`: commit `4def920`.
- PR #194 (история версий проектов) объединён в `main`: commit `bc6101298e337872ba9743812af7e6881d3a5484`.
- PR #195 (документация после #194) объединён в `main`: commit `7b6bc2e6a4e76bbcf34be98cc7c3385c2bc10b61`.
- PR #196 (аварийное резервное сохранение в IndexedDB) объединён в `main`: commit `c66f22ee32dc4b44187f93603eadbda8256255ff`.
- PR #197 (уникальные имена Pages artifacts) объединён: commit `94eb768bae5c2515c2f610755b4465b1fd951864`.
- PR #198 (разделение build/upload и deploy Pages на зависимые jobs) объединён: commit `39d68f71478e00c2a4e4848c80f9f91466b25b33`.
- PR #200 (совместимая пара upload-pages-artifact@v4 и deploy-pages@v4) объединён: commit `624128aceecca7c8f8722abe40feb01ce992e900`.
- PR #199 (устойчивость AI Usage к Storage SecurityError и отсутствующим Neurons metrics) объединён: commit `0bd3aab42fdb8fc45dda62ae853d77a88d117e12`.
- PR #201 (обновление handoff и roadmap после PR #197–#200) объединён: commit `b185029b9aae6f7069c9f6223c08975d9397e37a`.
- PR #202 (E2E для оставшихся действий редактора и Publish Manager) объединён: commit `5380c84b6e34e4e42a0ed26e6ba65b21b2189268`.
- Полный CI PR #194 перед слиянием прошёл успешно: run `44777592604` — Node 20, Node 22, Workers Build и E2E.
- Post-merge CI после PR #200: run `44786022454` завершился успешно (Node 20/22, Workers Build, E2E); Pages deployment run `44786022419` успешно опубликовал сайт.
- Post-merge CI после PR #199: run `44787215101` завершился успешно (Node 20/22, Workers Build, E2E); Pages deployment run `44787215164` завершился успешно.
- Post-merge CI после PR #202: run `44790645964` завершился успешно (Node 20/22, Workers Build, E2E); Pages deployment run `44790646103` завершился успешно.
- История версий проектов хранится в IndexedDB: ручные снимки, сравнение, восстановление, автоматический снимок перед откатом, последние 10 версий на проект.
- PR #196 объединён: аварийная резервная копия текущего состояния редактора записывается в IndexedDB, если localStorage недоступен или переполнен; при старте восстанавливается более свежая копия. E2E проверяет quota error → backup → reload → restore.
- Pages pipeline исправлен в PR #197, #198 и #200: артефакты имеют уникальные имена; сборка/загрузка и deploy разделены на зависимые jobs; uploader v4 совместим с deploy action v4. Успешные публикации подтверждены runs `44786022419` и `44787215164`.
- Cloudflare Workers не публиковать без отдельной задачи и подтверждённого плана.

## Проект

UNIQUE DESIGN STUDIO — студия генерации и рестайлинга сайтов. Основной сценарий: ниша и параметры бизнеса → анализ и Design Brief → Design DNA / концепция → тексты и визуальные задания → сборка HTML → проверка качества и экспорт.

Ключевые направления:
- Автопилот создания сайта и генерация контента.
- Антишаблонная архитектура, дизайн-концепции и библиотека решений.
- Cinematic Motion Engine и адаптивный интерфейс.
- Генерация изображений через Cloudflare Workers AI.
- AI Usage: журнал операций, токены и Neurons; PR #199 защищает чтение настроек от Storage SecurityError и не трактует `neurons: null` как нулевой расход.
- Сохранение проектов, импорт/экспорт и защита от повреждённых данных.
- Prompt Manager: версии пользовательских инструкций для AI-модулей.

## Техническая карта

- Репозиторий: `marcostavar24633-cyber/unique-design-studio`.
- Пакет: ES modules, Node.js >= 20.
- Основные команды: `npm test`, `npm run build`, `npm run test:e2e`.
- Движок: `src/engine/`.
- Интерфейс студии: `studio/`.
- Сборка: `scripts/build.mjs`.
- AI backend: Cloudflare Worker; endpoint и конфигурацию сверять с актуальным кодом, не полагаться на старые URL из истории чата.

## Подтверждённые наработки по истории проекта

Ниже — исторические сведения из предыдущей передачи контекста. Перед выпуском сверяйте реализацию и коммиты в Git:
- A02 Cinematic Motion: стекло, наклон, параллакс, кинетика, бюджет движения и reduced-motion (PR #111).
- A03 сохранение/восстановление/импорт/экспорт и защита от некорректного JSON (PR #104, #99).
- A04 AI Usage: журнал AI-операций и учёт токенов (PR #113).
- Cinematic Hero Engine PRO упоминался как коммит #117.
- Prompt Manager: интерфейс и интеграция находятся в `main`; PR #192 добавил полный браузерный E2E-набор. Проверка PR прошла на Node 20/22, Workers Build и E2E.
- Project Version History: `studio/project-history.js` хранит снимки в IndexedDB отдельно от метаданных; есть сравнение, restore с резервной копией и лимит 10 версий. E2E проверяет сохранение, сравнение, восстановление и лимит.
- Publish Manager: локальная история публикаций и команды существующей CLI доступны в интерфейсе; реальные публикации не выполняются автоматически.
- История версий проекта реализована в PR #194; снимки хранятся в IndexedDB отдельно от текущего localStorage.
- Аварийное сохранение редактора реализовано в PR #196; IndexedDB используется как резервный путь при сбое localStorage.
- AI Usage hardening реализован в PR #199: корректная обработка недоступного localStorage, явное состояние «нет данных» для отсутствующих Neurons, E2E для обоих сценариев и запись фактических route/provider/usage полей в журнале фото-запросов при наличии этих данных от сервера.
- PR #202 добавил `tests/e2e/editor-controls.mjs`: новый проект без потери реестра, AI diagnostics, сравнение/применение версий, HTTPS-проверка и локальная история Publish Manager, загрузка JSON/HTML. Тест не выполняет реальный deploy.

## Незавершённые задачи / обязательная проверка

- [x] Добавлен интерфейс `studio/prompt-manager.html`: выбор 5 модулей, редактор, сохранение версии, активация/откат, история, импорт/экспорт.
- [x] Исправлен безопасный доступ к localStorage: чтение объекта хранилища выполняется внутри защищённого блока.
- [x] Для image-generation введены английские инструкции и лимит 1 000 символов; итоговый prompt сохраняет инструкции в пределах лимита Worker 2 000 символов.
- [x] Подключён Content Director к сборке промта сайта; Design Director получает пользовательские инструкции в задаче `design-review`; Market Research дополняет правила работы с уже предоставленными источниками. Сам поиск по-прежнему требует отдельного search-адаптера.
- [x] Добавлены unit-тесты Prompt Manager и лимиты модулей: тексты/исследование — 1 500, Design Director — 1 800, изображения — 1 000 символов.
- [x] PR #192: полный CI успешен (Node 20, Node 22, Workers Build, Prompt Manager E2E); объединён в `main`.
- [x] GitHub Pages deployment для commit `8be03a5` завершился успешно.
- [x] Повторный CI после merge на `main`: run `44776100369` завершился успешно (Node 20, Node 22, Workers Build, E2E).
- [x] GitHub Pages deployment после PR #193: run `44776100287` завершился успешно для commit `4def920`.
- [x] PR #194: история версий проектов в IndexedDB — объединён в `main`; полный CI до слияния прошёл успешно.
- [x] Post-merge CI на `main`: run `44777915069` завершился успешно (Node 20, Node 22, Workers Build, E2E).
- [ ] Проверить актуальный Cloudflare Worker deployment и отдельно подтвердить реальные AI-запросы и вставку изображений. Не считать Workers dry-run публикацией.
- [x] GitHub Pages deployment после PR #200: run `44786022419` успешно завершил build и deploy.
- [x] Повторный Pages deployment после PR #199: run `44787215164` завершился успешно.
- [x] PR #202: браузерные E2E-проверки редакторских действий и Publish Manager; pre-merge CI и post-merge CI `44790645964` успешны.
- [x] PR #199: AI Usage E2E подтверждает обработку SecurityError и отсутствующего Neurons metric; pre-merge CI `44786890662` и post-merge CI `44787215101` успешны.

## Правила разработки и передачи

1. Перед изменениями прочитать этот файл и проверить актуальный `main`, рабочую ветку, открытые PR и последние коммиты.
2. Не дублировать уже реализованное; проверять исходники и тесты.
3. Работать небольшими логическими коммитами и PR; не обходить обязательные проверки.
4. При полностью успешном CI и отсутствии конфликтов разрешено автоматически объединять подготовленные PR методом squash; не сливать при красных/ожидающих проверках.
5. После каждого завершённого изменения обновлять статус задач, тесты, известные ограничения и следующие шаги.
6. Не заявлять об успешном деплое без подтверждения соответствующего deployment workflow; Workers и секреты не менять без отдельного разрешения.
7. Секреты, API-токены и приватные ключи никогда не записывать в этот файл.
8. Git-блок ниже обновляется автоматически после push; содержимое выше — содержательная документация, её нужно редактировать вместе с изменениями архитектуры.

## Автоматически обновляемые сведения Git

<!-- HANDOFF:AUTO:START -->
Время обновления: 2026-12-12T04:44:53.572Z
Ветка: main
Последний commit: 62fdb9a6f53df283873aff1ef7fc140cf80f3e53
Дата коммита: 2026-12-12T08:44:41+04:00
Сообщение: Installable studio with offline recovery and isolated shell caching (#338)

Последние коммиты:
- 62fdb9a · 2026-12-12 · Installable studio with offline recovery and isolated shell caching (#338)
- 9e7509b · 2026-12-12 · Claim the first studio client, isolate shell requests and verify offline recovery and connectivity
- 07f43eb · 2026-12-12 · Include new PWA build dependencies in release test fixtures
- e07bff4 · 2026-12-12 · Run PWA offline browser test in CI
- 4591582 · 2026-12-12 · Add browser test for offline editor and project recovery
- a08bf66 · 2026-12-12 · Enable offline editor using build-time public assets
- dc91545 · 2026-12-12 · Version offline cache by static content hash
- e87bf1d · 2026-12-12 · Generate offline static asset allowlist at build time
<!-- HANDOFF:AUTO:END -->

## PWA — проверка перед релизом

Запускайте `node tests/e2e/pwa-offline.mjs` с Chromium после npm ci и npm run install:e2e-browser. Проверка собирает dist, ждёт управления первой вкладкой, проверяет ключи Cache Storage, восстановление бренда без сети и возврат подключения. В кеш попадают только статические файлы сборки без credentials и редиректов. Проекты остаются в localStorage и IndexedDB. При изменении версии CSS синхронизируйте URL с обработчиком в studio/sw.js.
