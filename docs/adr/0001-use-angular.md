# ADR 0001 — Angular вместо React

Статус: согласовано.

Решение: Angular 22, последняя стабильная версия ветки, TypeScript, Angular CLI. Standalone Components. SCSS, Vitest, Playwright. Electron остаётся. Миграция выгодна сейчас, когда реализован только технический каркас.

Последствия: переинициализация frontend и сборки, перенос чистой доменной модели и тестов, Angular Router с hash location при загрузке из файла, проверка относительных ресурсов и сборок на Linux и Windows. Проверить совместимость Node/TypeScript по angular.dev/reference/versions; зафиксировать lockfile.
