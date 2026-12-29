# Darts Tournament

Локальное приложение для турниров по дартсу. Версия 0.2 — Angular 22.3.4 (CLI 22.3.2), чистый TypeScript + Electron для Linux и Windows.

## Запуск

Поддерживаемая версия Node.js 24 LTS (>=24.15.0 в ветке 24) или совместимая версия по angular.dev/reference/versions, npm.

```sh
npm ci
npm run dev
```

- Веб-сборка: `npm run build`.
- Просмотр собранного приложения: `npm run preview`.
- Electron: `npm run desktop`.
- Linux (AppImage): `npm run package:linux` в Linux.
- Windows (установщик NSIS): `npm run package:win` в Windows или подготовленном окружении сборки.
- Проверки: `npm run check`.
- E2E: `npx playwright install chromium`, затем `npm run test:ui`.

Пакеты сохраняются в `release/`. Перед запуском AppImage на Linux сделайте файл исполняемым с помощью `chmod +x`.

В Angular-каркасе реализованы маршрут настроек, сенсорные профили масштаба и сохранение этой настройки. Домен включает модель дротика, валидацию сумм подхода и начальную стратегию 21. MatchEngine, 501, крикет, турниры, остальные функциональные страницы и основное JSON-хранилище ещё не реализованы.

## Документация

- [Требования](docs/requirements.md)
- [Архитектура](docs/architecture.md)
- [Domain design](docs/domain.md)
- [Code Style](docs/code-style.md)
- [ADR](docs/adr/)
- [План](docs/roadmap.md)
- [Проверки](docs/verification.md)
