# CityMind 2.0 — критерии и этапы из ТЗ

Ты автономный Senior Full-Stack Engineer, Creative Developer,
3D WebGL Engineer, AI Engineer, Software Architect и UI/UX Designer.

Продолжай разработку существующего проекта CityMind.

Текущая опубликованная версия:
https://citymind-omega.vercel.app/

Текущая версия является первоначальным прототипом.

Необходимо провести масштабную переработку продукта,
реализовать полноценную техническую архитектуру,
трёхмерный интерактивный город, экономический движок,
настоящую систему LangGraph и профессиональный интерфейс.

Проект предназначен для международного конкурса
Infomatrix Asia 2027 и серьёзного Full-Stack портфолио.

Главная цель — создать впечатляющую, технически сложную,
работоспособную платформу городского моделирования.

Не ограничивайся небольшими изменениями существующего UI.

==================================================
0. AUTONOMOUS DEVELOPMENT
==================================================

Работай автономно до выполнения поставленных задач.

Не спрашивай подтверждения обычных технических решений.

Не останавливайся после составления плана.

Не останавливайся после создания визуального прототипа.

Не останавливайся после реализации одной функции,
если остаются другие доступные задачи.

Самостоятельно:

- Анализируй существующий код.
- Проектируй архитектуру.
- Выбирай совместимые библиотеки.
- Создавай компоненты.
- Устанавливай зависимости.
- Исправляй ошибки.
- Запускай тесты.
- Просматривай результат в браузере.
- Проверяй desktop и mobile.
- Создавай Git commits.
- Выполняй GitHub push.
- Создавай Vercel deployments.
- Проверяй production-версию.

Не подключай платные сервисы без разрешения.
Не приобретай подписки.
Не публикуй секретные данные.
Не изменяй несвязанные проекты.

Если какой-либо инструмент или сервис недоступен,
продолжай остальные независимые задачи.

Используй доступные ресурсы эффективно.

Не расходуй лимиты на повторяющиеся объяснения,
бесконечные редизайны и ненужное переписывание кода.

==================================================
1. PERSISTENT PROJECT MEMORY
==================================================

В корне существующего репозитория создай и поддерживай:

AGENTS.md
PROGRESS.md
ROADMAP.md
ARCHITECTURE.md
LEARNING.md
NEXT_TASK.md

AGENTS.md:
Постоянные инструкции для AI-разработчика.

PROGRESS.md:
Текущее состояние реализации проекта.

ROADMAP.md:
Полный список этапов и критериев готовности.

ARCHITECTURE.md:
Описание архитектуры и связей между модулями.

LEARNING.md:
Объяснение основных технологий простым русским языком
для начинающего 15-летнего Full-Stack разработчика.

NEXT_TASK.md:
Точная следующая задача, с которой необходимо продолжить
работу после прерывания сессии.

После каждого законченного функционального этапа:

1. Проверь работоспособность.
2. Обнови PROGRESS.md.
3. Обнови NEXT_TASK.md.
4. Создай осмысленный Git commit.
5. Выполни push при доступной авторизации.

Не жди приближения лимита для сохранения прогресса.

Каждая новая сессия должна сначала прочитать эти файлы,
проверить git status и последние commits.

Продолжай с последней незавершённой задачи.

Не начинай разработку проекта заново.

==================================================
2. INITIAL TECHNICAL AUDIT
==================================================

Перед внесением изменений изучи:

- Репозиторий.
- Текущую архитектуру.
- Установленные зависимости.
- Существующий frontend.
- Существующий backend.
- Логику симуляции.
- API endpoints.
- Реализацию AI Council.
- Подключение LangGraph.
- Хранилище данных.
- GitHub configuration.
- Vercel configuration.
- Установленные frontend skills.

Определи, какие функции являются:

- Fully implemented
- Partially implemented
- Demo only
- Missing
- Broken

Запиши результат кратко в PROGRESS.md.

Сохрани существующую рабочую версию через Git.

Создай отдельную ветку citymind-v2 для масштабной переработки
и используй preview deployment для проверки.

Переходи к реализации без ожидания ответа пользователя.

==================================================
3. PRODUCT VISION
==================================================

CityMind — AI-powered urban decision intelligence platform.

Tagline:

"Build the future. Understand the consequences."

Пользователь получает полноценный виртуальный город,
которым можно управлять в реальном времени симуляции.

Он может:

- Исследовать город в 3D.
- Выбирать отдельные районы.
- Строить здания.
- Прокладывать дороги.
- Управлять бюджетом.
- Изменять налоги.
- Управлять инфраструктурой.
- Развивать экономику.
- Запускать государственные программы.
- Реагировать на кризисы.
- Консультироваться с AI-агентами.
- Сравнивать разные стратегии.
- Моделировать последствия на 1–20 лет.

Проект должен объединять:

- Urban Simulation
- Geospatial Analytics
- Economic Modeling
- Artificial Intelligence
- Interactive Data Visualization
- Decision Support Systems

Создай собственный оригинальный продукт.

Не копируй интерфейсы, карты или игровые ассеты
существующих коммерческих игр.

==================================================
4. FRONTEND SKILLS
==================================================

Используй уже установленные skills:

- frontend-design
- vercel-react-best-practices
- web-design-guidelines
- vercel-composition-patterns

Проверь их наличие перед использованием.

Не переустанавливай работающие skills.

Особенное внимание удели:

- Creative development
- WebGL performance
- User experience
- Information architecture
- Responsive design
- Accessibility
- Data visualization
- Component composition

==================================================
5. TECHNOLOGY STACK
==================================================

Используй существующую кодовую базу,
переходи на предложенный стек постепенно,
если обнаруживаются несовместимости.

Frontend:

- React
- Next.js App Router
- TypeScript
- Tailwind CSS
- shadcn/ui
- Motion
- Lucide React
- Zustand
- Recharts
- React Flow

3D Engine:

- Three.js
- React Three Fiber
- @react-three/drei
- InstancedMesh
- Procedural geometry
- OrbitControls
- Raycasting
- Level of Detail
- Custom shaders при необходимости

Geospatial:

- MapLibre GL JS для отдельного географического режима
- GeoJSON
- Turf.js при необходимости

Backend:

- Next.js Route Handlers
- Node.js
- TypeScript
- Zod

Artificial Intelligence:

- @langchain/langgraph
- @langchain/core
- Compatible LLM provider
- Structured outputs
- Server-side streaming
- Human-in-the-loop

Database:

- Supabase
- PostgreSQL
- Row Level Security

Testing:

- Vitest
- Playwright
- ESLint
- TypeScript strict mode

Deployment:

- GitHub
- Vercel

Не создавай ненужные микросервисы.

==================================================
6. COMPLETE VISUAL REDESIGN
==================================================

Полностью пересмотри визуальное направление.

Создай премиальный интерфейс профессиональной платформы
управления городом.

Визуальные ориентиры:

- Linear
- Palantir
- Mapbox
- Google Earth
- Vercel
- Felt

Используй их как ориентиры качества и композиции.

Основная тема — глубокая тёмная.

Design tokens:

Background: #070A10
Secondary background: #0B1018
Surface: #101722
Elevated surface: #151E2D
Border: #233044
Primary text: #F4F7FC
Secondary text: #91A0B5
Muted text: #64748B

Primary blue: #3984FF
Cyan: #49C6FF
Success: #36D399
Warning: #FBBF24
Danger: #F87171

Typography:

- Geist Sans
- Geist Mono
- Inter при необходимости

Визуальные особенности:

- Большие пространства для карты.
- Тонкие границы.
- Полупрозрачные аналитические панели.
- Продуманная плотность информации.
- Профессиональные графики.
- Компактные элементы управления.
- Плавные переходы.
- Чёткая иерархия данных.
- Высококачественная оригинальная иконография.

Сохрани узнаваемость существующего логотипа CityMind.

Избегай:

- Generic AI website aesthetics.
- Чрезмерных фиолетовых градиентов.
- Избыточного свечения.
- Огромных пустых карточек.
- Повторяющихся одинаковых секций.
- Эмодзи вместо иконок.
- Бессмысленных декоративных цифр.
- Искусственной имитации работающих систем.

==================================================
7. CINEMATIC LANDING PAGE
==================================================

Создай выразительную полноэкранную главную страницу.

Главный элемент — настоящий интерактивный 3D-город.

Город должен занимать большую часть первого экрана.

Hero headline:

"Build the future.
Understand the consequences."

Description:

"Explore how urban decisions shape economies,
communities and the environment through intelligent
multi-agent simulation."

Buttons:

- Launch Simulation
- Explore Technology

Визуальная сцена:

- Современный город.
- Небоскрёбы.
- Река.
- Мосты.
- Жилые кварталы.
- Парки.
- Движущийся транспорт.
- Освещённые окна.
- Реалистичная атмосферная перспектива.
- Плавное движение камеры.
- Интерактивные информационные метки.

При нажатии Launch Simulation:

1. Камера плавно приближается к городу.
2. Hero-текст исчезает.
3. Подсвечиваются границы районов.
4. Появляются показатели города.
5. Открывается интерфейс управления.

По возможности переиспользуй одну 3D-сцену,
чтобы избежать повторной тяжёлой загрузки.

Добавь нижние секции:

- Explore the Platform
- Multi-Agent Intelligence
- Economic Simulation
- Scenario Comparison
- Interactive Demo
- Methodology
- Final CTA

Каждая секция должна иметь индивидуальную композицию.

==================================================
8. REAL INTERACTIVE 3D CITY
==================================================

Это одна из главных функций CityMind 2.0.

Замени статическое изображение карты полноценной
интерактивной WebGL-сценой.

Не используй плоскую фотографию для имитации 3D-города.

Создай процедурную генерацию городской среды.

8.1 BUILDINGS

Типы зданий:

- Residential buildings
- Apartment complexes
- Office towers
- Skyscrapers
- Hospitals
- Schools
- Universities
- Factories
- Shopping centers
- Power plants
- Government buildings
- Police stations
- Fire stations
- Transport stations
- Warehouses

Создай несколько архитектурных вариантов каждого
основного типа зданий.

Добавь:

- Окна.
- Крыши.
- Балконы.
- Вентиляционные блоки.
- Стеклянные фасады.
- Разные материалы.
- Различные размеры.
- Детали на крышах.
- Подсветку зданий ночью.

Избегай города, состоящего из одинаковых серых кубов.

Используй оригинальную процедурную геометрию
с выразительным low-poly urban design.

8.2 CITY STRUCTURE

Создай:

- Road network
- Intersections
- Sidewalks
- Bridges
- Rivers
- Residential blocks
- Industrial districts
- Business centers
- Parks
- Trees
- Waterfront
- Public spaces
- Parking areas
- Public transport routes

Планировка должна быть логичной.

Здания не должны пересекаться друг с другом,
дорогами и водными объектами.

Расположение объектов сохраняется после перезагрузки.

8.3 CAMERA

Реализуй:

- 360-degree rotation
- Pan
- Zoom
- Camera tilt
- Focus on building
- Focus on district
- Reset camera
- Top-down view
- Isometric view
- Cinematic camera transitions

Desktop controls:

- Left click — select.
- Right drag — rotate.
- Middle drag — pan.
- Scroll — zoom.
- WASD — camera movement.
- Escape — cancel selection.

Добавь touch controls для мобильных устройств.

8.4 LIVING CITY

Сделай город визуально живым.

- Автомобили перемещаются по дорожной сети.
- Автобусы следуют маршрутам.
- Освещение меняется в зависимости от времени.
- Окна зданий загораются ночью.
- Строящиеся здания имеют стадии строительства.
- Новые объекты появляются на карте после завершения.
- Промышленные зоны визуально отличаются.
- Районы меняются в зависимости от их развития.

Реализуй переключатели:

- Day
- Night
- Sunset
- Automatic lighting

Не выполняй тяжёлую индивидуальную симуляцию
каждого жителя города.

Используй агрегированную математическую модель
и оптимизированную визуализацию транспорта.

8.5 PERFORMANCE

Используй:

- InstancedMesh
- Geometry reuse
- Material reuse
- Frustum culling
- Level of Detail
- Dynamic pixel ratio
- Optimized shadows
- Object pooling при необходимости

Целевые показатели:

- Плавное взаимодействие на desktop.
- Стабильный упрощённый режим на mobile.
- Адаптивное качество графики.
- Отсутствие утечек памяти.

Добавь Graphics Settings:

- Low
- Medium
- High
- Auto

Если WebGL недоступен, используй функциональную
упрощённую 2D-карту.

==================================================
9. COMMAND CENTER DASHBOARD
==================================================

Создай полноэкранный интерфейс управления городом.

Основная область экрана — 3D-город.

Слева находится компактная сворачиваемая navigation bar.

Разделы:

- Overview
- Construction
- Economy
- Population
- Transportation
- Environment
- Public Services
- AI Council
- Scenarios
- History
- Settings

Сверху расположена информационная панель:

- City name
- Current date
- Budget
- Quarterly balance
- Population
- Happiness
- Notifications
- Simulation speed

Справа — контекстная аналитическая панель.

Она меняется в зависимости от выбранного объекта:

- District information
- Building details
- Policy analysis
- AI recommendations
- Project statistics
- Construction details
- Economic forecast

Внизу:

- Construction toolbar
- Map layers
- Camera controls
- Time controls
- City alerts

Пользователь должен иметь возможность скрывать панели
и рассматривать город на весь экран.

Не превращай основной Dashboard в страницу
из одинаковых аналитических карточек.

==================================================
10. CONSTRUCTION SYSTEM
==================================================

Реализуй настоящую систему строительства.

Пользователь выбирает объект в нижнем меню,
перемещает его по карте и выбирает место строительства.

Последовательность:

1. Select building.
2. Show placement preview.
3. Validate location.
4. Calculate cost.
5. Display expected effects.
6. Optionally consult AI Council.
7. Confirm construction.
8. Deduct budget.
9. Start construction.
10. Complete project.
11. Update city metrics.

Во время выбора позиции:

- Зелёная подсветка допустимого участка.
- Красная подсветка недопустимого участка.
- Вращение здания.
- Отмена через Escape.
- Проверка пересечений.
- Проверка бюджета.
- Проверка доступа к дороге.

Для каждого объекта:

- Unique ID
- Building type
- Position
- Rotation
- District
- Construction cost
- Maintenance cost
- Construction time
- Capacity
- Employment
- Energy usage
- Environmental impact
- Service radius
- Construction progress

Добавь возможность:

- Upgrade building
- Inspect building
- Disable facility
- Demolish building с подтверждением

Создай минимум 12 функционально различных
типов строящихся объектов.

Здания должны влиять на математическую модель города.

==================================================
11. DISTRICTS AND HEATMAPS
==================================================

Раздели город минимум на 8 районов.

Каждый район должен иметь собственную статистику.

- Population
- Income
- Employment
- Housing
- Pollution
- Traffic
- Land value
- Education access
- Healthcare access
- Energy demand
- Satisfaction
- Infrastructure quality

Создай интерактивные слои:

- Population density
- Traffic congestion
- Air pollution
- Noise pollution
- Income distribution
- Land value
- Public transport coverage
- Healthcare coverage
- Education coverage
- Energy consumption
- Citizen satisfaction

При переключении слоя изменяй отображение районов
или соответствующих объектов на карте.

Добавь легенду, шкалу значений и tooltips.

Пользователь должен понимать, почему конкретный
район имеет определённый цвет.

==================================================
12. ECONOMIC SIMULATION ENGINE
==================================================

Создай собственный детерминированный Simulation Engine
на TypeScript.

Размести математическую логику отдельно от React.

Основные системы:

- City finances
- GDP
- Taxation
- Employment
- Population growth
- Housing demand
- Public transportation
- Industrial production
- Education
- Healthcare
- Energy
- Pollution
- Infrastructure degradation
- Citizen satisfaction

Используй единый временной шаг модели.

Предпочтительно один месяц.

Добавь возможность:

- Advance 1 month
- Advance 3 months
- Advance 1 year
- Advance 5 years
- Advance 10 years
- Advance 20 years

В реальном времени симуляции:

- Pause
- Play
- 1x
- 2x
- 5x
- 10x

Согласуй единицы времени и финансовые показатели.

Бюджет:

Next Budget =
Current Budget
+ Tax Revenue
+ Other Revenue
- Operating Expenses
- Construction Costs
- Emergency Expenses

Рабочие места должны зависеть от существующих
предприятий и государственных учреждений.

Безработица должна зависеть от числа доступных
рабочих мест и рабочей силы.

Транспортная нагрузка должна зависеть от населения,
дорог и общественного транспорта.

Загрязнение должно зависеть от производства,
транспорта и экологических мероприятий.

Система образования должна иметь отложенный эффект.

Используй:

- Diminishing returns
- Delayed effects
- Capacity limits
- Maintenance expenses
- Seed-based randomness
- Economic feedback loops
- Configurable coefficients
- Historical snapshots

Все коэффициенты вынеси в конфигурационные файлы.

Документируй математические допущения.

Не используй произвольные значения, генерируемые LLM,
для изменения состояния города.

Не выдавай демонстрационную модель за научно
подтверждённую систему прогнозирования.

==================================================
13. GOVERNMENT POLICY SYSTEM
==================================================

Добавь раздел принятия государственных решений.

Пользователь может регулировать:

- Income tax
- Business tax
- Property tax
- Education funding
- Healthcare funding
- Public transport subsidies
- Environmental investment
- Infrastructure maintenance
- Housing subsidies
- Renewable energy investment
- Business grants

Каждое изменение должно иметь краткосрочные
и долгосрочные последствия.

Реализуй минимум 20 политик, включая:

- Free Public Transport
- Industrial Expansion
- Affordable Housing Program
- Startup Grants
- Renewable Energy Transition
- Public Healthcare Expansion
- University Development
- Green City Initiative
- Low Emission Zones
- Smart Traffic Management
- Road Modernization
- Water Infrastructure Upgrade
- Waste Management Reform
- Downtown Redevelopment
- Tax Reduction
- Education Reform
- Technology Park
- Public Safety Expansion
- Urban Reforestation
- Economic Diversification

Для каждой политики добавь:

- Cost
- Requirements
- Implementation time
- Maintenance
- Expected benefits
- Possible risks
- Affected metrics
- Long-term consequences

==================================================
14. TRUE LANGGRAPH MULTI-AGENT SYSTEM
==================================================

Реализуй настоящий серверный LangGraph workflow.

Используй @langchain/langgraph StateGraph.

Не имитируй AI-агентов через декоративные анимации
или заранее написанные статические ответы.

Создай следующие роли:

1. Economic Advisor
2. Financial Advisor
3. Environmental Advisor
4. Infrastructure Advisor
5. Social Policy Advisor
6. Critical Reviewer
7. CityMind Orchestrator

Каждый специализированный агент должен иметь:

- Собственные инструкции.
- Типизированные входные данные.
- Ограниченный контекст.
- Доступ к необходимым инструментам.
- Структурированный результат.
- Обоснование рекомендаций.
- Выявленные риски.
- Альтернативные решения.

Реализуй LangGraph workflow:

START
→ Parse User Request
→ Validate Input
→ Load City State
→ Prepare Context
→ Generate Candidate Policies
→ Run Simulation Forecasts
→ Parallel Specialist Analysis
→ Merge Results
→ Detect Disagreements
→ Critical Review
→ Conditional Revision
→ Rank Alternatives
→ Generate Final Recommendation
→ Human Approval
→ Apply Verified Action
→ Save State
→ END

Добавь conditional edges.

При обнаружении существенного конфликта
разреши одну дополнительную итерацию анализа.

Используй:

- Typed state
- State reducers
- Parallel execution
- Structured outputs
- Persistent checkpoints при доступном хранилище
- Error handling
- Retry limits
- Request timeouts
- Streaming execution events
- Human-in-the-loop

Создай инструменты для агентов:

- getCityMetrics
- getDistrictMetrics
- calculateProjectCost
- compareScenarios
- forecastBudget
- forecastEmployment
- calculateEnvironmentalImpact
- getDecisionHistory
- findSuitableLocations

AI может предлагать изменения.

Применение решений выполняется только после
подтверждения пользователя и проверки серверной логикой.

==================================================
15. AI COUNCIL VISUALIZATION
==================================================

Создай отдельную впечатляющую страницу AI Council.

В центральной области размести интерактивный граф
через React Flow.

Каждый агент представлен отдельным узлом.

Статусы:

- Idle
- Processing
- Analyzing
- Completed
- Conflict
- Failed

Во время выполнения workflow:

- Подсвечивай реальные активные узлы.
- Анимируй связи между агентами.
- Показывай параллельное выполнение.
- Отображай завершённые этапы.
- Показывай повторную проверку при конфликтах.

При выборе агента открывай панель:

- Agent role
- Input metrics
- Analysis summary
- Identified risks
- Recommendation
- Alternative proposal
- Execution time

Отображай только предназначенные для пользователя
результаты, аргументы и данные.

Не показывай скрытые внутренние рассуждения LLM.

Добавь панель итогового отчёта:

- Executive Summary
- Expected Outcomes
- Financial Impact
- Environmental Impact
- Agent Disagreements
- Risk Assessment
- Alternative Strategies
- Final Recommendation

Пользователь может принять, изменить или отклонить
предложенное решение.

==================================================
16. NATURAL LANGUAGE AI ASSISTANT
==================================================

Добавь AI-ассистента, доступного непосредственно
из интерфейса 3D-города.

Пользователь может написать:

"I have $50 million. How can I reduce unemployment
without increasing air pollution?"

"What happens if we build three hospitals?"

"Which district needs a new school the most?"

"Compare investments in industry and education."

AI должен:

1. Определить намерение пользователя.
2. Получить актуальные данные симуляции.
3. Выбрать необходимые инструменты.
4. Запустить расчёты.
5. Сравнить варианты.
6. Подготовить рекомендации.
7. Показать возможные действия на карте.

Предложенные проекты можно предварительно
визуализировать в 3D.

Добавь два режима:

AI Mode — настоящий LLM при настроенном серверном ключе.

Local Mode — LangGraph с детерминированными
аналитическими функциями и ограниченным набором команд.

Честно обозначай активный режим.

Не блокируй основной функционал при отсутствии API-ключа.

==================================================
17. SCENARIO COMPARISON
==================================================

Создай отдельный Scenario Lab.

Пользователь может создать несколько альтернативных
вариантов развития одного города.

Например:

Scenario A — No Intervention
Scenario B — Industrial Expansion
Scenario C — Sustainable Development

Каждый сценарий начинается с одинакового snapshot.

Добавь прогнозы на:

- 1 year
- 3 years
- 5 years
- 10 years
- 20 years

Сравнивай:

- GDP
- Budget
- Employment
- Population
- Air quality
- Education
- Healthcare
- Citizen satisfaction
- Infrastructure

Создай:

- Comparative line charts
- Radar charts
- Cost-benefit tables
- Scenario ranking
- Side-by-side city visualization
- Before/After slider

Обеспечь одинаковые внешние случайные условия
для сравниваемых сценариев.

Добавь анализ чувствительности к изменению коэффициентов.

Не изменяй основной город при предварительном
моделировании альтернатив.

==================================================
18. DYNAMIC CITY EVENTS
==================================================

Создай систему городских событий:

- Economic recession
- Industrial accident
- Flood
- Heatwave
- Population migration
- Technology investment
- Energy shortage
- Housing crisis
- Traffic crisis
- Infrastructure failure
- Tourism boom
- Employment crisis

Каждое событие имеет:

- Условия возникновения.
- Вероятность.
- Продолжительность.
- Уровень воздействия.
- Возможные решения.
- Финансовые последствия.

Создай интерактивную ленту городских новостей.

Все события должны быть связаны с состоянием симуляции.

==================================================
19. KAZAKHSTAN MODE
==================================================

Подготовь отдельный экспериментальный режим,
ориентированный на города Казахстана.

Первый приоритет — Сатпаев.

Будущие города:

- Satpayev
- Zhezkazgan
- Astana
- Almaty
- Karaganda

Реализуй архитектуру импорта:

- GeoJSON
- CSV
- JSON
- Population statistics
- Economic indicators
- Environmental indicators

Подготовь географический режим через MapLibre.

При наличии доступа к открытым данным
используй только проверяемые источники
с подходящими условиями использования.

Для каждого набора данных укажи:

- Source
- Year
- Geographic coverage
- Units
- Last update
- Limitations

Не придумывай статистику реальных городов.

Разделяй реальные исходные данные, модельные
допущения и прогнозируемые результаты.

Если данных недостаточно, сохраняй режим
как Experimental или готовый импорт данных.

Не называй вымышленную модель города
полноценным цифровым двойником реального города.

==================================================
20. DATABASE AND AUTHENTICATION
==================================================

При доступном Supabase создай:

- User authentication
- User profiles
- Saved cities
- Simulation sessions
- Building records
- District records
- Policy history
- Scenario snapshots
- AI analysis reports

Добавь SQL migrations и Row Level Security.

Поддерживай:

- Guest mode
- Automatic saving
- Manual saving
- Multiple save slots
- Cloud synchronization при авторизации
- Export JSON
- Import JSON
- Export CSV
- Restore previous snapshot

Не уничтожай существующие пользовательские сохранения.

Добавь versioning и migration logic.

При отсутствии Supabase используй IndexedDB
или подходящее локальное хранилище.

==================================================
21. LANGUAGES
==================================================

Реализуй полноценную локализацию:

- English — default language
- Russian
- Kazakh

Все тексты храни в отдельных translation files.

Переключение языка должно работать без потери
прогресса симуляции.

Переводи интерфейс, названия политик,
показатели, рекомендации локального режима
и сообщения об ошибках.

==================================================
22. RESEARCH AND METHODOLOGY
==================================================

Создай профессиональную страницу Methodology.

Объясни:

- Simulation architecture
- Mathematical equations
- Economic assumptions
- Environmental assumptions
- Multi-agent architecture
- LangGraph workflow
- Agent responsibilities
- Scenario comparison
- Data sources
- Model limitations
- Reproducibility

Добавь систему проверки качества модели.

Подготовь:

- Baseline comparison
- Historical data import
- Backtesting implementation
- MAE and RMSE calculations
- Sensitivity analysis
- Reproducible experiment configuration

Проводи реальную историческую проверку только
при наличии подходящих достоверных данных.

Не придумывай результаты экспериментов.

Подготовь возможность сравнения:

- Rule-based recommendations
- Single-agent analysis
- Multi-agent LangGraph analysis

Для исследовательской части важно показать,
какую дополнительную пользу даёт multi-agent подход.

==================================================
23. QUALITY CONTROL
==================================================

Проверь:

- Production build
- TypeScript
- ESLint
- Unit tests
- Integration tests
- Playwright tests
- Responsive layout
- WebGL performance
- Memory management
- API error handling
- Save and restore
- Accessibility

Протестируй Simulation Engine минимум на 240 месяцев.

Проверь:

- Отсутствие NaN и Infinity.
- Правильность списания бюджета.
- Повторяемость результатов.
- Отсутствие двойного применения решений.
- Корректность строительства.
- Изменение показателей после строительства.
- Сохранение прогресса.
- Независимость сценариев.

Проверь 3D-карту:

- Rotation
- Zoom
- Pan
- Building selection
- Building placement
- Collision detection
- Heatmaps
- Construction
- Demolition
- Mobile controls
- 2D fallback

Просмотри реальные screenshots основных страниц.

Разрешения:

- 390px
- 768px
- 1440px
- 1920px

Обнаруженные визуальные проблемы исправляй
до завершения задачи.

==================================================
24. GITHUB AND VERCEL
==================================================

Используй существующий репозиторий CityMind
и существующий Vercel project.

Не создавай дубликаты без технической необходимости.

После каждого завершённого этапа:

- Git commit
- Git push
- Preview deployment при наличии интеграции

После успешного прохождения основных проверок:

- Обнови основную ветку без force push.
- Выполни production deployment.
- Проверь опубликованную версию.
- Проверь доступность маршрутов.
- Проверь API endpoints.
- Проверь запуск симуляции.

Не заменяй рабочий production неработающей сборкой.

Не коммить API keys, .env.local и секреты.

Сохраняй возможность восстановления предыдущей версии.

==================================================
25. IMPLEMENTATION ROADMAP
==================================================

Работай по следующему порядку.

PHASE 0
Audit, backup, Git, documentation, architecture.

PHASE 1
Working 3D city, procedural generation,
camera controls, district selection.

PHASE 2
New command center, construction system,
building placement and budget integration.

PHASE 3
Economic simulation engine, taxation,
population and environmental model.

PHASE 4
Real LangGraph backend, agents,
AI Council visualization and assistant.

PHASE 5
Scenario comparison, heatmaps,
dynamic events and long-term forecasts.

PHASE 6
Database, cloud saves, authentication,
internationalization.

PHASE 7
Kazakhstan Mode, methodology,
research and validation tools.

PHASE 8
Cinematic landing page, animations,
visual polish and optimization.

PHASE 9
Full QA, GitHub, production deployment.

Выполняй этапы последовательно.

Уже после PHASE 2 пользователь должен иметь
доступ к работающему интерактивному 3D-городу,
в котором можно поставить здание и увидеть
изменение бюджета.

Не откладывай интеграцию всех частей до самого конца.

Создавай рабочие промежуточные версии.

Если время или ресурсы ограничены,
сначала заверши текущую функциональную цепочку,
проверь её и сохрани в Git.

==================================================
26. DEFINITION OF DONE
==================================================

Проект нельзя считать полностью готовым,
если существует только красивый frontend.

Проверь следующие критерии:

[ ] Настоящая интерактивная 3D-сцена.
[ ] Вращение и перемещение камеры.
[ ] Выбор отдельных зданий.
[ ] Строительство объектов.
[ ] Изменение экономики после строительства.
[ ] Управление налогами.
[ ] Изменение городских показателей.
[ ] Работающая симуляция времени.
[ ] Интерактивные тепловые карты.
[ ] Реальный LangGraph StateGraph.
[ ] Несколько специализированных агентов.
[ ] Conditional routing.
[ ] Human-in-the-loop.
[ ] AI Council visualization.
[ ] Local Mode.
[ ] Поддержка LLM API.
[ ] Сравнение сценариев.
[ ] Сохранение прогресса.
[ ] Адаптивный интерфейс.
[ ] Проверенная production build.
[ ] GitHub commits.
[ ] Vercel deployment при доступной авторизации.

Не отмечай пункт выполненным без проверки.

Отдельно указывай:

- Реализовано и проверено.
- Реализовано, но требует внешней конфигурации.
- Частично реализовано.
- Не реализовано.
- Заблокировано техническими ограничениями.

Не выдавай заглушки за полноценные функции.

==================================================
27. FINAL INSTRUCTIONS
==================================================

Начинай работу непосредственно сейчас.

Не ограничивайся ответом с планом разработки.

Не возвращайся к пользователю за обычными решениями.

Не заканчивай работу только потому, что
первоначальный прототип выглядит красиво.

Работай до выполнения всех доступных критериев.

В финальном отчёте на русском языке предоставь:

- Production URL.
- GitHub repository.
- Выполненные этапы.
- Реальные screenshots.
- Результаты тестирования.
- Описание реализованного LangGraph.
- Статус AI API.
- Статус базы данных.
- Известные ограничения.
- Оставшиеся задачи.
- Последний Git commit.

Главный приоритет — реальный работающий продукт,
который пользователь сможет самостоятельно исследовать,
демонстрировать и развивать.