# Реестр модулей Unique Design Studio

Срез UDS-01 от 12 декабря 2026 года по `main` на `e1994523d0489ad435b453d4880426db1152c18e`. Статус описывает код этой ревизии. Номера PR указывают на связанные работы. Указаны существующие тесты в `tests/` без суффикса `.test.mjs`, результаты запусков следует фиксировать отдельно. Пути без каталога относятся к `src/engine/`.

## Проектирование и генерация

| Модуль и статус | Код и зависимости | PR и тесты | Ограничение и следующий шаг |
|---|---|---|---|
| Генерация по нише, работает локально по коду | `autopilot.js` строит черновик, анализ аудитории и ТЗ. `index.js` вызывает нормализацию из `project.js`, концепцию из `concept.js`, рендер и аудит | #349, #350 · autopilot, engine, compat | Проверить неизвестные ниши и отсутствие подмены пользовательских фактов |
| Design Brief, DNA и разнообразие, интегрированы | `concept.js` использует `data.js`, сравнивает отпечатки с реестром. `index.js` ранжирует до пяти локальных вариантов | #312, #350 · diversity, uniqueness, architecture-variants | Сравнить реальные скриншоты при одинаковом контенте |
| Исследование рынка и анализ URL, частично | `market-intelligence.js` требует адаптеров search и fetchPage, `site-analysis.js` извлекает профиль из HTML и CSS, `library.js` хранит референсы | #245, #287, #290 · market-intelligence, site-analysis, library | Без поиска возвращает not_performed. Для редизайна добавить сравнение исходной и новой страницы с проверкой сохранённых фактов |
| Контент и редактура, частично | `copywriting.js`, `content-intelligence.js`, `worker/content-engine.js`, `worker/content-quality.js` обрабатывают локальные и модельные тексты | #245, #304, #349 · copywriting-engine, content-quality, content-intelligence | Проверить русские кавычки, клише, неподтверждённые цены и отзывы после повторной генерации |
| Промпты, интегрированы | `prompt.js`, `prompt-manager.js`, `studio/prompt-manager.html` используют версионируемый реестр и JSON | #192 · prompt-manager, prompt-modes | Проверять применение пользовательских инструкций на каждом пути запроса |
| AI First, доступен по выбору | `index.js` → generateAiPreview → `worker/index.js` → `ai-design-pipeline.js`. Этапы Creative, UX и UI используют `ai-creative-direction.js`, `ai-ux-architecture.js`, `ai-composition.js`. При неудаче предусмотрен локальный generate | #318, #323, #336 · ai-design-pipeline, ai-ux-architecture, worker-ai | До двух попыток UI. Проверить реальные ответы по этапам, стоимость и сохранность порядка секций после исправлений |
| Сравнение AI-вариантов, частично | `ai-design-ranking.js` сравнивает независимые генерации. `studio/ai-directions.js` создаёт три трактовки одной композиции, `studio/ai-ranking.js` использует замеры и при доступности растровые данные | #319, #332, #347 · ai-design-ranking, ai-ranking, ai-directions | Три трактовки опираются на фиксированные режимы. Проверить ручной выбор, различия и качество при запрете чтения canvas |
| Visual Critic, частично | `scripts/capture-ai-preview.mjs`, `scripts/vision-provider.mjs`, `ai-visual-critic.js` обрабатывают снимки. `studio/ai-layout-review.js` измеряет iframe и повторно проверяет типографику | #325, #326, #342, #347 · ai-visual-critic, vision-provider, ai-layout-review | В студии заданы 320, 390, 768, 1280 px. Добавить 375, 1024, 1440 px. Проверить оценку снимков реальным провайдером и откат при ухудшении |

Количество ключей и записей проверено импортом Node.js из `src/engine/index.js` и `src/style-presets.js`. В ARCHETYPES 30 записей, STYLE_PRESETS 20, DIRECTIONS 16, TYPES 8, WEB_FONT_PAIRS 8, NAV_LABELS 20, NICHES 24. Число меток навигации не доказывает наличие такого же числа различимых реализаций. Словарь фотовизуализации следует проверять отдельно.

## Студия и материалы

| Модуль и статус | Код и зависимости | PR и тесты | Ограничение и следующий шаг |
|---|---|---|---|
| Основной редактор и экспорт, интегрированы | `studio/studio.js` связывает поля, секции, изображения, импорт JSON и предпросмотр с `canvas.js`, `render.js`, `computed-geometry.js` | #340, #351 · canvas-moves, computed-geometry, editor-import-ids, output | Проверить совпадение предпросмотра и HTML после перестановки секций и смены ширины |
| Редактор AI, частично | `ai-composition-edit.js` валидирует перестановки, стили, сетку и мобильный порядок. `studio/ai-draft.js` хранит до 30 отмен, `studio/ai-layout-review.js` вызывает `ai-composition-render.js` и `ai-enrichment-render.js` | #337, #345 · ai-composition-edit, ai-draft, ai-enrichment-render | Для изображения changeContent меняет alt. Проверить замену самого файла и добавить дублирование элементов с независимыми ключами |
| Библиотека и версии, локально | `studio/project-library.js`, `studio/project-history.js`, `studio/project-storage.js` обслуживают поиск, избранное, сортировку, восстановление и версии в браузере | #194, #344, #346 · project-library, project-history, project-storage | Проверить восстановление при исчерпании квоты. Между профилями переносить JSON, облачная синхронизация не подтверждена |
| Фотографии, частично | `image-director.js` и `photo-brief.js` описывают кадры. generateProjectImages в `studio/studio.js` заполняет пустые места первого экрана, услуг, галереи и кейсов через `worker/index.js`. Есть прогресс и ручная загрузка | #187, #291 · image-director, photo-brief, worker-image | В этой очереди нет отдельного фона и замены заполненного кадра. Добавить выбор одного кадра, правку промпта и подтверждение замены после проверки результата |
| Движение и эффекты, интегрированы частично | `motion.js`, `effects.js`, `cinematic/transitions.js`, `ai-motion.js`, `scripts/audit-preview-motion.mjs` обслуживают разные пути рендера | #309–311, #334 · motion, effects, transitions, preview-motion-browser | Проверить отключение, скорость, интенсивность и reduced motion в обоих экспортированных вариантах |
| 3D Studio, отдельный редактор | `studio/scene-editor.html` загружает Three.js 0.180.0 и OrbitControls с jsDelivr. `studio/scene-editor.js` использует `ai-scene-session.js`, `ai-scene-interactive.js`, `ai-scene-project.js` для трансформаций, материалов, истории и JSON | #329, #335 · ai-scene-session, ai-scene-interactive, ai-scene-project-autosave | Подтвердить реальный WebGL, сенсорное управление и восстановление сцены. Проверить поведение при недоступности CDN и статичное представление без WebGL |

## Проверки и доставка

| Модуль и статус | Код и зависимости | PR и тесты | Ограничение и следующий шаг |
|---|---|---|---|
| Аудит и исправления, интегрированы | `audit.js`, `quality.js`, `layout-qa.js` работают с HTML и моделью проекта | #313, #342 · quality, layout-qa, audit-regressions, security | Дополнить проверками клавиатуры, контраста и переполнений в браузере |
| SEO и структура сайта, частично | `render.js` формирует HTML, Open Graph и Schema.org Organization из проекта и концепции | #351 затрагивает общий рендер · output, engine | В движке не найден единый экспорт набора страниц с canonical, sitemap и robots.txt. Сначала определить маршруты, общую навигацию и метаданные страниц |
| Worker и учёт расходов, частично | `worker/index.js` обслуживает генерацию, диагностику и /api/usage, `worker/gateway.js` работает с провайдерами. `studio/studio.js` разделяет токены и Neurons | #283, #318, #323 · gateway-response, worker, ai-worker-diagnostics | Значение 10 000 в интерфейсе служит ориентиром. Проверить тариф аккаунта и серверное ограничение суммарных затрат до массовых запросов |
| CLI и публикация, интегрированы частично | `bin/uds.js` и `cloudflare-pages.js` используют Wrangler и существующий проект Pages. Сама студия собирается через `scripts/build.mjs` и публикуется через `.github/workflows/pages.yml` | #100 · cloudflare-pages, build, build-release | Раздельно проверять публикацию студии и клиентского HTML. Не считать доступность студии подтверждением доставки форм в CRM |
| PWA, интегрирована | `studio/manifest.webmanifest`, `studio/pwa.js`, `studio/sw.js` зависят от браузера и доступных кэшированных ресурсов | #338, #341, #348 · pwa-install | Проверить обновление уже установленного приложения с проектами, затем холодный запуск без сети |
| Android, отладочная оболочка | `android/StudioActivity.java` открывает браузер или Custom Tabs. `android/build-debug.sh` требует JDK и Android SDK | #339 · `.github/workflows/android-debug.yml` и ручной сценарий `android/README.md` | Нужны проверка установки и скачивания на устройстве, экспорт, запуск в авиарежиме и отдельная релизная подпись |

## Изменения после исходного среза

- Браузерная проверка studio/ai-layout-review.js измеряет семь ширин. ai-visual-critic.js отделяет оценку снимков от проверки CSS. В tests/preview-motion-browser.test.mjs реальные PNG передаются тестовому обработчику.
- autopilot.js исключает редакторские инструкции из типовых пар и описаний. Для мебели и студии добавлены ответы на вопросы без обещаний сроков и цен. Тесты generator-russian-copy, library и autopilot.
- concept.js, typography-layout.js, variety.js, project.js, motion.js и cinematic/ учитывают длину заголовка, размеры фото, подписи и отключение эффектов. Тест contextual-design.
- studio/studio.js останавливает очередь после смены проекта и синхронизирует кадрирование и мобильные источники при удалении фото. Тесты image-generation-context, gallery-delete-metadata.
- studio/scene-editor.js использует ai-scene-preview.js при потере WebGL или недоступности CDN. studio/sw.js разрешает автономную навигацию к странице редактора. Регрессия в tests/e2e/pwa-offline.mjs проверяет изменение формы, добавление, отмену, повтор и перезагрузку без сети.

## Проверки пакета 12 декабря 2026 года

Node 24.22.3, системный Chromium, Playwright из lock-файла. Исходный npm test дал 657 успешных проверок и одну пропущенную. После интеграции npm run build прошёл, npm test с UDS_BROWSER_MOTION_TEST=1 дал 669 успешных проверок без пропусков. Изображения и ответы vision в тестах имитируются, PNG экранов и измерения CSS получены в Chromium.

В ходе npm run test:e2e пройдены 470 проверок вёрстки, библиотека, редактор репозитория, сохранение, восстановление и экспорт HTML и JSON. Прогон прерывался в editor-controls из-за пустого FAQ и затем из-за счётчика для старых четырёх ширин. После правок проверять этот сценарий отдельно и в CI. Сценарии изображений, квиза и офлайн-обновления PWA пройдены отдельно. На семи ширинах проверены главная студии и тестовый AI-заголовок. Это не покрытие всех страниц на семи ширинах.

Three.js 0.180.0 подставлен из пакета npm для проверки WebGL в Chromium с программным рендерингом из-за ошибки сертификата CDN. Проверены отрисовка, смена формы, отмена и повтор, импорт сцены с тем же числом объектов и добавление объекта. На физических устройствах и с платным AI проверки не выполнялись.

На момент аудита публичные корень, студия и Worker /health отвечали HTTP 200. GitHub Actions показал успешный CI для ea20c34 и Pages для e199452, но опубликованный release.json содержал ea20c34. Эти результаты относятся к базе, статус новой ветки проверяется отдельно.

## UDS-02 · Изменения от c87face

| Область | Реализация | Проверка и ограничения |
|---|---|---|
| Заполнение полей | studio/demo-fields.js, studio/studio.js, src/engine/project.js | demo-fields и e2e/generator-sections-quiz. Убраны автодобавление демопакетов, контактов и виджетов. При чтении старых проектов исключаются исходная пара SVG и неизменённый демонстрационный расчёт. Реальные фотографии и изменённые ставки остаются. Остальные старые тексты проверять вручную. |
| AI-команда | src/engine/index.js, ai-design-enrichment.js и studio/ai-ranking.js | design-preview-integration, e2e/design-pipeline. После проверки ключей, ролей и структуры в редактор попадают до трёх разных композиций. Изображения и URL кнопок в брифе заменяются описаниями. Оригинальность по одному отпечатку не доказана. |
| Расход | worker/design-budget.js, index.js, gateway.js и nvidia.js | worker-ai. Учитываются попытки, повторы и переход между провайдерами в одном запуске. Суточная аналитика Neurons отдельная. У стороннего сервера возможны свои правила. |
| Снимки | scripts/review-ai-preview.mjs и refine-visual-preview.mjs | visual-ranking, ai-preview-review, visual-refinement-architecture. В Node вызвать rankVisualPreviews с candidates от rankAiDesigns, брифом, локальным контентом и опциями visionRequest, maxVisionRequests, signal. При отсутствии двух сопоставимых оценок автоматического выбора нет. Коррекция refineVisualPreview имеет свой бюджет. В браузере остаётся локальное сравнение без пересылки снимков. |
| Одно изображение | studio/studio.js, существующий imageSlots и составитель промптов | image-generation-context, e2e/image-generation. В «Проверка» открыть задание на изображение. Запрос относится к одному слоту, задаётся собственный промпт. Проверьте соответствие товара оригиналу до публикации. |

Локальная проверка UDS-02 на Node 24.22.3 и Chromium — npm test с UDS_BROWSER_MOTION_TEST=1 прошёл 687/687, npm run build и npm run test:e2e:quick успешны. В отдельных браузерных прогонах прошли выбор и отмена макета, остановка запроса, смена фото, сохранение и экспорт. На 320, 375, 390, 768, 1024, 1280 и 1440 px проверены ширина панели настроек и диалога промпта. Локальные тесты используют mock провайдеров, PNG и вычисленные стили получены в Chromium. Полный E2E проверяется в CI для конкретного SHA.
