# Архитектура MVP — Angular, проектная версия 0.2

Согласовано: Angular 22 (последняя стабильная версия ветки при установке), TypeScript, гибридная Clean Architecture + Feature-first, Angular Signals с единым AppStore, собственные UI-компоненты + Angular CDK по необходимости, типизированные функции/classes Use Cases по необходимости. Electron для Linux и Windows, Angular CLI, SCSS, Zod, Vitest, Playwright, ESLint, Prettier, Electron Builder. Каркас мигрирован на Angular 22.3.4, Angular CLI 22.3.2. Документ описывает также целевые модули, которые будут добавляться последовательно.

## 1. Слои и направления зависимостей

```mermaid
flowchart TD
    UI[Angular app: Presentation] --> APP[Application: сценарии и порты]
    APP --> DOM[Domain: модели, правила]
    INF[Infrastructure: адаптеры] --> APP
    INF --> DOM
    BOOT[Angular composition root] --> UI
    BOOT --> APP
    BOOT --> INF
```

Domain не импортирует Angular, RxJS, Electron, Zod, DOM, файловую систему. Application независим от Angular и определяет порты и сценарии; Infrastructure реализует порты; Angular вызывает сценарии. Composition root связывает зависимости. Не вводим отдельные npm-пакеты/монорепозиторий в MVP.

## 2. Целевая структура

```text
src/
  domain/             # модели и правила (docs/domain.md)
  application/
    players/
    teams/
    tournaments/
    matches/
    persistence/      # AppState, порты, сценарии импорта/экспорта
  infrastructure/
    persistence/
    platform/
  app/
    app.ts
    app.html
    app.scss
    app.config.ts     # DI composition root
    app.routes.ts
    shell/
    state/
      app-store.ts
    features/
      dashboard/
      players/
      teams/
      tournaments/
      matches/
      history/
      settings/
    shared/
      ui/
      directives/
      pipes/
  styles/
    _tokens.scss
    _typography.scss
    _themes.scss
  main.ts
  index.html
  styles.scss
electron/
  main/
  preload/
e2e/
docs/
```

Логически связанные файлы компонента TypeScript/HTML/SCSS и локальные тесты расположены рядом. Standalone Components, lazy loading маршрутов, Angular Reactive Forms для сложных форм, input()/output() для презентационных компонентов. Без глобальных папок компонентов всех функций. Доменные модели не дублируются в Angular. Shared содержит лишь действительно общие UI-элементы.

## 3. Доменные контракты

См. domain.md: правила 21, 501 и крикета, GameRules, MatchEngine, Fixture, MatchPlay, LegRecord, TurnRecord, Participant, очерёдность, replay, алгоритмы кругового и олимпийского форматов, тестовая матрица. Игровая и турнирная логика независимы от платформы.

## 4. Application

Чистые типизированные функции Use Case для изменений AppState; классы только когда необходима осмысленная зависимость/состояние. Результат Result<T, E> для ожидаемых бизнес-ошибок, исключения технического ввода-вывода обрабатываются на прикладной/инфраструктурной границе. Команды получают идентификаторы/время извне, домен детерминирован.
Use Cases: CreatePlayer, UpdateTeamRoster, CreateTournament, SelectTournamentLineup, StartTournament, StartMatch, RegisterDart, ConfirmTurn, RegisterTotal, UndoLastAction, StartNextLeg, CorrectCompletedMatch, ImportData, ExportData, RestoreSession.
Прикладной слой проверяет ссылочную целостность и межсущностные инварианты; отдельные игровые правила находятся в Domain.

## 5. Angular AppStore

Единый AppStore — приватный signal<AppState>, read-only представления; feature-local stores/фасады хранят только параметры UI/выборки, не копируют постоянные данные. Производные результаты (счёт, standings, match status) вычисляются через computed и доменные проекторы. Effects не используются для распространения состояния или цепочек записи.

Последовательность: действие компонента → AppStore/feature facade → Application Use Case → Domain → nextState → Repository.save → публикация в AppStore. Операции сериализуются, недопустимы повторные подтверждения подхода быстрыми нажатиями. Save failure = видимая ошибка, предыдущий подтверждённый snapshot остаётся доступен, повтор операции безопасен. Черновик подхода видим/сохраняем; подтверждение фиксирует один подход. Конкретный UI-компонент не изменяет коллекции непосредственно.

## 6. Storage

```ts
interface AppStateRepository {
  load(): Promise<string | null>;
  loadBackup(): Promise<string | null>;
  save(contents: string, previous: string | null, importing: boolean): Promise<void>;
}
```

Application задаёт контракт, а Angular выбирает браузерный или настольный адаптер. Браузер хранит основной JSON в localStorage. Electron записывает JSON в `app.getPath('userData')` через временный файл и атомарную замену. В обеих версиях используется конверт `{schemaVersion, updatedAt, data}`. Zod проверяет структуру, а Application и Domain проверяют ссылки и инварианты. Чтение и импорт поддерживают v1 и v2. Запись использует v2. Версия формата независима от версии релиза.

Переход v1 → v2 в `state-json.ts` проверяет исходную структуру, переносит все поля и добавляет пустой объект `statistics`. Это место для будущих JSON-данных статистики. Сейчас приложение сохраняет их при изменениях и экспорте, но не вычисляет показатели. Источником результатов остаются журналы матчей. Перед записью проверяются новая схема, ссылки и воспроизведение истории. При загрузке v1 AppStore сохраняет обновлённый файл с резервированием исходника до разрешения команд. При ошибке записи или неизвестной версии запись и импорт блокируются. В браузере исходник сохраняется в ключе резервной копии до следующего импорта.

При изменении формата сохраните схемы старых версий, добавьте следующий последовательный переход в `readEnvelope`, обновите `SCHEMA_VERSION` и список допустимых версий в `state-files.cjs`. Проверьте загрузку и импорт каждой старой версии, историю завершённых и текущих матчей, статистику, отказ записи и открытие будущего формата.

В текущей реализации репозиторий передаёт сериализованный конверт. AppStore применяет команду к сохранённому состоянию и публикует обновление после успешной записи. Во время записи новые команды блокируются. Браузер защищает запись между вкладками через Web Locks, когда API доступен, и сверяет данные хранилища с последней прочитанной версией. Для импорта браузер сохраняет отдельную резервную копию. Electron создаёт копию предыдущего валидного состояния перед каждой заменой. При ошибке чтения AppStore пробует открыть резервную копию.

Формат v1 хранит справочники, турниры с журналами матчей и масштаб интерфейса. Масштаб из прежнего ключа `darts.ui-density` читается при первом запуске с пустым хранилищем. Файлы больше 20 МиБ отклоняются до записи. Проверка импорта сверяет сохранённый план с правилами жеребьёвки и воспроизводит каждую сыгранную встречу.

## 7. Electron

Main: окно, диалоги, файлы и полноэкранный режим. Renderer: Angular, одна кодовая база с веб-версией. Preload: типизированный минимальный IPC API через contextBridge. contextIsolation=true, sandbox=true, nodeIntegration=false. Нет произвольного доступа renderer к файловой системе. Каналы строго перечислены, типы сообщений проверяются на границе. Внешняя навигация заблокирована.
Angular CLI собирает клиентский bundle в `dist/<project>/browser`. Electron загружает его из файла с относительным `baseHref` и маршрутизацией `withHashLocation`. После загрузки из `file:` приложение закрепляет базовый адрес за `index.html`. Это сохраняет адрес файла при переходах по разделам и проверке происхождения IPC-запросов. Electron Builder упаковывает Linux-версию в AppImage со статическим runtime и Windows-версию в установщик NSIS. Зависимости проекта фиксируются в lockfile.

## 8. UI и адаптивность

При ширине окна до 980 CSS px включительно меню изначально скрыто и закрывается после выбора раздела. На широких экранах боковая панель изначально открыта. Кнопка в шапке переключает видимость меню. При переходе через границу 980 px и при перезапуске применяется исходное состояние для текущей ширины.

Собственная библиотека переиспользуемых компонентов; CDK при необходимости для диалогов/фокуса и доступности. SCSS и design tokens; responsive Grid/Flexbox, clamp(), min touch targets 48/64/80 CSS px в standard/touch/large. Сенсорный режим по умолчанию, ручная смена масштаба, полноэкранный режим, видимый фокус, нет hover-only действий, aria-live для состояния хода. Клавиатура ввода бросков общая; scoreboards различаются по режимам. Физические размеры проверяются при системном масштабировании в Linux и Windows и на целевом тачскрине.

## 9. Тестирование

Vitest: тесты чистых доменных правил и Use Cases рядом с кодом (*.spec.ts); Angular CLI unit tests компонентов/Store (TestBed при необходимости); Playwright E2E в e2e; сборка и проверка desktop-версий для Linux и Windows. Тесты ошибок сохранения, восстановления матча, нарушенных ссылок, импорта, исправления зависимости сетки. Актуальные результаты проверок мигрированного каркаса — verification.md. React-прототип 0.1 не является текущей реализацией.
