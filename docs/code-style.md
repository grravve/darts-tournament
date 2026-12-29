# Code Style — Angular 22 + TypeScript

- TypeScript strict, строгая проверка Angular templates, noUncheckedIndexedAccess. Не использовать any, @ts-ignore и небезопасные type assertions без обоснования.
- PascalCase сущности/классы/компоненты; camelCase переменные/функции; UPPER_SNAKE_CASE фиксированные глобальные константы.
- kebab-case имена файлов; связанные TypeScript/HTML/SCSS и _.spec.ts рядом, один основной концепт на файл. Компоненты standalone, selector app-_. Предпочитать inject() для Angular-зависимостей; input()/output() для презентационных компонентов.
- Организация Angular кода по feature; не смешивать чистые доменные правила с Angular, RxJS, Zod, IO. Application чистый, принимает зависимости явно.
- Предпочитать readonly-массивы, discriminated unions, чистые функции, явные ошибки и guard clauses. Не создавать класс, если достаточна функция.
- AppStore единственный источник постоянного состояния; computed для производных значений; никакого дублирования результатов и мутирования сигналов извне.
- Не дублировать бизнес-валидацию в UI. Не сохранять выдуманные броски при вводе суммы.
- Комментарии объясняют причину нестандартного решения. Публичные use cases/порты имеют явные типы параметров и результата.
- Prettier: 2 пробела, одинарные кавычки, semicolons, trailing comma, ширина 100. ESLint для TS и Angular templates; не отключать правила ради CI.
- Тесты *.spec.ts рядом с кодом, Arrange–Act–Assert; E2E отдельно. Изменения правил отражать в документации и тестах.
- После миграции запускать npm run check (lint, test, typecheck, build). Сборки Linux и Windows и сценарии Playwright проверяются отдельно.
