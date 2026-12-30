import type { CommandError } from '../../application/app-command';
import type { StateReadError } from '../../infrastructure/persistence/state-json';

const MESSAGES: Partial<Record<CommandError | StateReadError, string>> = {
  EMPTY_NAME: 'Введите название или имя.',
  DUPLICATE_ID: 'Эта запись уже существует.',
  DUPLICATE_PLAYER: 'Один игрок может участвовать только один раз.',
  DUPLICATE_PARTICIPANT: 'Выберите каждого участника только один раз.',
  INVALID_PAIR: 'Выберите двух разных игроков из состава команды.',
  PLAYER_UNAVAILABLE: 'Выбранный игрок недоступен. Проверьте состав.',
  TEAM_UNAVAILABLE: 'Выбранная команда недоступна.',
  INVALID_MATCH_SETTINGS: 'Количество легов и число яиц должны быть целыми числами больше нуля.',
  NOT_ENOUGH_PARTICIPANTS: 'Для старта нужны как минимум два участника.',
  TOURNAMENT_LOCKED: 'Состав и настройки турнира уже зафиксированы.',
  TOURNAMENT_INCOMPLETE: 'Сыграйте оставшиеся встречи и разрешите равенства.',
  TIE_BREAK_NOT_REQUIRED: 'Для этой пары дополнительный матч уже назначен или не требуется.',
  FIXTURE_NOT_READY: 'Дождитесь определения обеих сторон матча.',
  INVALID_DART: 'Этот бросок недопустим.',
  INVALID_TURN: 'Проверьте длину подхода или сумму. Подход обычно состоит из трёх дротиков.',
  TOTAL_INPUT_NOT_ALLOWED: 'Для этого подхода укажите каждый дротик отдельно.',
  DRAFT_IN_PROGRESS: 'Сначала подтвердите или очистите черновик подхода.',
  NOTHING_TO_UNDO: 'В журнале пока нечего отменять.',
  NO_ACTIVE_LEG: 'Сначала откройте следующий лег.',
  INVALID_JSON: 'Файл не удалось прочитать как JSON.',
  MIGRATION_FAILED: 'Не удалось перенести данные старой версии. Проверьте файл и историю матчей.',
  UNSUPPORTED_VERSION: 'Версия формата этого файла не поддерживается.',
  INVALID_DATA: 'В файле повреждены данные, ссылки или история матчей.',
  FILE_TOO_LARGE: 'Размер файла превышает 20 МБ.',
};

export function commandMessage(error: CommandError | StateReadError): string {
  return MESSAGES[error] ?? 'Действие сейчас недоступно. Проверьте состояние турнира или матча.';
}
