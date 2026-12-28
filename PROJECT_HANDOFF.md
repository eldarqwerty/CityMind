# CityMind 2.0 · передача, публикация, откат

Запуск и проверки описаны в [README.md](README.md), устройство — в [ARCHITECTURE.md](ARCHITECTURE.md). Руководство по первой версии лежит в [docs/v1](docs/v1/PROJECT_HANDOFF.md).

## Версии

| Ориентир | Что содержит |
|---|---|
| `main` | Последняя проверенная версия |
| `citymind-v2` | Ветка разработки 2.0 |
| [`v1.0.0`](https://github.com/eldarqwerty/CityMind/tree/v1.0.0) | Первая версия на Vite и Express |
| Vercel | Проект `citymind`, команда `eldarqwerty121-2148`. Production 2.0: `dpl_9eqycDkBXKFxS3zSpzQUeWgmaR5d`. Первая версия для отката: `dpl_54d8roLDCfYGc4vELSF8FAzfv8K2` |

## Публикация

Используйте существующий проект, второй не создавайте. `vercel.json` задаёт Next.js и каталог `.next`, поэтому прежние настройки Vite в проекте не мешают.

1. Привяжите рабочую копию.

```sh
npx vercel login
npx vercel link --scope eldarqwerty121-2148 --project citymind
```

2. Для Preview задайте отдельное хранилище. Не используйте для проверок производственный `BLOB_READ_WRITE_TOKEN`.
3. Выпустите Preview.

```sh
npx vercel deploy --scope eldarqwerty121-2148
```

4. Проверьте страницы, запись города, повтор запроса со старой версией (ответ 409) и `/classic` с прежней cookie.
5. После проверки выпустите Production.

```sh
npx vercel deploy --prod --scope eldarqwerty121-2148
```

6. Прогоните проверки на опубликованном адресе. Они создадут несколько новых гостевых городов.

```sh
E2E_URL=https://citymind-omega.vercel.app npm run e2e
```

Для защищённого Preview добавьте `E2E_SHARE` со значением `_vercel_share` из ссылки общего доступа. Push в GitHub сам по себе не запускает публикацию.

## Совместимость

- Города 2.0 и 1.0 хранятся под разными ключами. Первая версия продолжает читать свои записи через прежние `/api/session`, `/api/state`, `/api/commands`.
- Cookie `cm_sid` общая. Очистка cookie означает новый гостевой город.
- `/dashboard` и `/map` ведут в `/city`. Прежние экраны доступны в `/classic`.
- Снимок города содержит версию схемы. Перед изменением структуры добавьте перенос и проверьте его на копиях.

## Откат

В Vercel откройте Deployments, выберите предыдущую исправную публикацию и нажмите Rollback. Данные первой версии не меняются, поэтому возврат к ней безопасен. Но в ней вернётся ошибка: город перестаёт сохраняться после пятой команды. Откат кода не восстанавливает хранилище. Историю Git не переписывайте.

## Supabase

1. Примените файл из [supabase/migrations](supabase/migrations) к новому проекту.
2. Добавьте адрес сайта в разрешённые адреса перенаправления.
3. Задайте две публичные переменные из `.env.example` и пересоберите приложение. Ключ `service_role` приложению не нужен.

## Skills

Навыки для работы над интерфейсом перечислены в [skills-lock.json](skills-lock.json). Каталог `.agents` не хранится в Git.

```sh
npx -y skills install --frozen-lockfile -a claude-code
```
