# Хуки для AI Ecosystem Catalog

Хук — команда, которую агент запускает по событию. Например, `Stop` срабатывает перед завершением ответа, а `PostToolUse` — после вызова инструмента. Хук не таймер и не проверка GitHub. Для работы по расписанию нужны Scheduled Tasks или GitHub Actions.

## Как выбрать событие

| Задача | Что завести | Как ограничить |
| --- | --- | --- |
| Напомнить, где остановились | `SessionStart` | Обычно хватает [AGENTS.md](AGENTS.md) и [STATUS.md](STATUS.md). Если нужен хук, передавай только краткий статус при старте, без загрузки всей переписки. |
| Проверить JSON и переводы | `PostToolUse` для быстрой проверки после сохранения или `Stop` для одной проверки в конце | Запускай `python3 scripts/check_i18n.py`, только если менялись данные, локали или логика переводов. Фильтруй событие по инструменту, а файлы проверяй скриптом. |
| Не забыть документацию | `Stop` + проверка на PR, если это обязательное условие | Хук один раз напоминает агенту, какой файл нужен. CI проверяет изменения независимо от агента. |
| Оповестить о завершении длинной задачи | `Stop` с уведомлением | Не уведомляй на каждый внутренний шаг. Для запроса ввода в Claude Code есть отдельное событие `Notification`. |

## Где настроить

- **Codex Desktop на Windows:** проектный файл `.codex/hooks.json`. После добавления или изменения открой **Settings → Hooks** или **Review hooks** и проверь конкретную команду. Новый или изменённый хук не выполняется до подтверждения. В CLI тот же список доступен через `/hooks`.
- **Claude Code (Desktop → Code → Local или CLI):** добавь ключ `hooks` в `.claude/settings.local.json`, чтобы попробовать только у себя, или в `.claude/settings.json`, чтобы поделиться с командой. При наличии настроек дополни их, не заменяя весь файл. Обычный чат Claude проектные хуки не запускает.
- Запусти новую локальную сессию из корня проекта и сначала проверь ту же команду вручную. В Windows может понадобиться `py -3` вместо `python3`. Если терминал работает, а Desktop нет, проверь, что интерпретатор доступен приложению и путь к скрипту верный.

## Пример. Поменялись карточки — нужен changelog

Для релиза с изменениями карточек обновляем [CHANGELOG.md](CHANGELOG.md). Если изменились правила локализации, обновляем [TRANSLATIONS.md](TRANSLATIONS.md). Если изменились опубликованный релиз или точка продолжения, обновляем [STATUS.md](STATUS.md). Типографика, рефакторинг без изменения поведения и правки самих документов не требуют искусственной записи в changelog.

Пример ниже реализует **только первое правило** для файлов релизных карточек `data/vN-extra.json` и `data/vN-extra.b64`. Это проверка наличия изменения, а не его смысла. Скопируй скрипт в `scripts/docs_hook.py`, если захочешь подключить хук. Скрипт ничего не пишет в репозиторий.

```python
import json
import re
import subprocess
import sys

event = json.load(sys.stdin)
if event.get("stop_hook_active"):
    print("{}")
    sys.exit(0)

def git(*args, cwd):
    return subprocess.check_output(["git", *args], cwd=cwd)

try:
    root = git("rev-parse", "--show-toplevel", cwd=event["cwd"]).decode().strip()
    tracked = git("diff", "--name-only", "--no-renames", "--diff-filter=AM",
                  "-z", "HEAD", "--", cwd=root)
    new = git("ls-files", "--others", "--exclude-standard", "-z", cwd=root)
except (OSError, subprocess.CalledProcessError):
    print(json.dumps({"systemMessage": "Не удалось проверить changelog через Git."}))
    sys.exit(0)

paths = set((tracked + new).split(b"\0"))
catalog_changed = any(re.fullmatch(rb"data/v\d+(?:\.\d+)?-extra\.(?:json|b64)", p)
                      for p in paths)
if catalog_changed and b"CHANGELOG.md" not in paths:
    print(json.dumps({
        "decision": "block",
        "reason": "Обнови CHANGELOG.md по фактическим изменениям карточек, затем заверши задачу.",
    }))
else:
    print("{}")
```

Один и тот же блок подходит для `.codex/hooks.json` и секции `hooks` в настройках Claude Code. Здесь команда показана для Windows с Python Launcher.

```json
{
  "hooks": {
    "Stop": [
      {
        "hooks": [
          { "type": "command", "command": "py -3 scripts/docs_hook.py", "timeout": 10 }
        ]
      }
    ]
  }
}
```

`Stop` срабатывает на каждом завершении ответа, но скрипт просит продолжить только при нужном изменении и не повторяет уже сработавшее напоминание. Он видит staged, unstaged и новые незакоммиченные файлы. Если изменения уже закоммичены или принадлежат другой задаче в том же рабочем дереве, сравнение с `HEAD` не подходит. Для этой проверки используй отдельную ветку/worktree и запускай её до коммита.

**Как проверить перед включением.** В тестовой ветке измени `data/v15-extra.json` без changelog — должно появиться одно напоминание. Добавь осмысленную запись в `CHANGELOG.md` — напоминания быть не должно. Проверь также правку, не затрагивающую карточки.

## Если документация обязательна для мержа

Локальный `Stop` не блокирует `git commit`, `git push` или merge. Для обязательного правила добавь отдельную проверку GitHub Actions на каждый PR. Пусть она сравнивает базу PR с его последним коммитом, проверяет список изменённых файлов и возвращает ошибку, если карточки менялись без `CHANGELOG.md`. Затем сделай успешный результат этой проверки обязательным для `main` в настройках защиты ветки или ruleset. В PR без изменений карточек проверка должна завершаться успешно. Наличие осмысленной записи остаётся частью ревью.

Этот файл — инструкция. Хуки и обязательная проверка не включены.

[Codex Hooks](https://learn.chatgpt.com/docs/hooks) · [Claude Code Hooks](https://code.claude.com/docs/en/hooks) · [GitHub: обязательные проверки](https://docs.github.com/en/repositories/configuring-branches-and-merges-in-your-repository/managing-protected-branches/about-protected-branches#require-status-checks-before-merging)
