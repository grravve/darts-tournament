# Darts Tournament

Локальное приложение для турниров по дартсу. Версия 0.3.0 — Angular 22.3.4 (CLI 22.3.2), чистый TypeScript + Electron для Linux и Windows.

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
- Проверка Electron: `npm run test:desktop` в графической сессии. Для проверки готового пакета передайте путь к исполняемому файлу через `DARTS_DESKTOP_EXE`. Коэффициент устройства можно задать через `DARTS_DESKTOP_SCALE`.

Пакеты сохраняются в `release/`. Перед запуском AppImage на Linux сделайте файл исполняемым с помощью `chmod +x`.

В справочнике создаются игроки и команды. В черновике турнира выбираются режим, формат, состав и порядок жеребьёвки. После запуска доступны таблица или сетка, табло матча и журнал подходов. Текущий матч можно продолжить после перезапуска, включая незаконченный подход.

В настройках доступны стандартный, сенсорный и крупный масштабы и перенос данных между браузером и Electron через JSON. Перед импортом приложение проверяет файл и запрашивает подтверждение замены. Кнопка «На весь экран» находится в верхней панели.

## Документация

- [Требования](docs/requirements.md)
- [Архитектура](docs/architecture.md)
- [Domain design](docs/domain.md)
- [Code Style](docs/code-style.md)
- [ADR](docs/adr/)
- [План](docs/roadmap.md)
- [Проверки](docs/verification.md)

## Релиз для Windows x64

Версия берётся из `package.json`. Для следующего релиза, например 0.3.1, выполните в актуальной ветке `main`:

```sh
npm version 0.3.1 --no-git-tag-version
git add package.json package-lock.json
git commit -m "RELEASE: 0.3.1"
git push origin main
```

Последний коммит в push должен иметь заголовок строго вида `RELEASE: X.Y.Z`. Если версия отличается от `package.json`, проверка завершится ошибкой. GitHub Actions запускает `npm run check`, собирает установщик NSIS и публикует его в GitHub Releases с тегом `vX.Y.Z`. Для каждой публикации используйте новую версию.
