# Колесо призов

Вендорский виджет «колесо призов» для вебкам-платформы: зритель платит токенами за вращение и получает услугу из меню модели. В репозитории лежат модель цены с документом, калькулятор, описание API, серверная часть и браузерный прототип интерфейсов.

## С чего начать

| Хочу | Куда идти |
| --- | --- |
| Понять математику: откуда берётся цена и шансы | [документ](docs/model.md) (страница: https://devmtsarev.github.io/wheel/docs/, [PDF](docs/model.pdf)) |
| Покрутить параметры и посмотреть графики | [калькулятор](https://devmtsarev.github.io/wheel/calc/) |
| Посчитать цены сразу для многих меню | `node calc/price.js calc/menus.example.json` |
| Посмотреть, как выглядит продукт | [демо](https://devmtsarev.github.io/wheel/demo/): зритель, оператор, управление |
| Узнать, как платформа подключается к колесу | [api/README.md](api/README.md) и [openapi.yaml](api/openapi.yaml) |
| Запустить сервер и пройти полный цикл вращения | `cd server && npm ci && npm run demo` |
| Понять, из каких частей состоит продукт и как проходит вращение | [ARCHITECTURE.md](ARCHITECTURE.md) |
| Узнать, как продукт должен вести себя в каждом сценарии (фичи, use cases, критерии приёмки) | [specs/](specs/README.md) |
| Узнать, что на очереди | Задачи проекта — [TODO.md](TODO.md), задачи фич — `tasks.md` в папках [specs/](specs/README.md#features) |
| Подготовиться к встрече с платформой: питч и вопросы | [business/](business/README.md) |

## Папки

| Папка | Что это | Состояние |
| --- | --- | --- |
| [`calc/`](calc/README.md) | Модель цены `model.js` — единственный источник формул. Рядом тесты с числами из документа, калькулятор и пакетный расчёт `price.js` | Рабочая; на неё опираются документ, калькулятор и сервер |
| [`docs/`](docs/README.md) | Документ с выводом формул, графиками и примерами. Исходник — `model.md` | Актуален для модели в `calc/` |
| [`specs/`](specs/README.md) | Фичи по папкам: в каждой `design.md`, сценарии использования UC-## с критериями приёмки и `tasks.md`. Общие пробелы G# и открытые вопросы Q# в `gaps.md`, границы MVP. Файлы на английском намеренно, кроме `tasks.md` | Источник правды о поведении продукта |
| [`business/`](business/README.md) | Клиент-платформа: питч, вопросы о её процессах, заметки встреч | Готовимся к первой встрече |
| [`api/`](api/README.md) | Контракт между платформой и вендором: OpenAPI 3.1, подпись запросов, порядок вращения, вебхуки, WebSocket | Спецификация; реализована в `server/` |
| [`server/`](server/README.md) | Серверная часть на Node.js по спецификации из `api/`: цены из `calc/model.js`, доказуемо честный розыгрыш, очередь модели, вебхуки | Работает с хранилищем в памяти; базы данных и панели управления для платформы пока нет |
| [`experience/`](experience/README.md) | Браузерный прототип трёх интерфейсов: колесо зрителя поверх сайта, рабочее место оператора, панель управления | Прототип без сервера: данные в localStorage, своя формула цены. Из него собирается боевой виджет зрителя (G20) |
| `demo/` | Постоянная ссылка, перенаправляет на `experience/` | — |

## Как части связаны

- **Одна модель цены.** Документ, калькулятор, `price.js` и сервер считают через `calc/model.js`. Формула меняется в одном месте, тесты проверяют числа документа.
- **Две формулы цены, одна общая модель.** Прототип в `experience/` считает цену и шансы своей формулой: шанс обратно пропорционален цене пункта, наценка 20% поверх меню, пустой сектор. Общая модель в `calc/` описывает её как одну из своих конфигураций; разбор — в разделе документа «Альтернативная модель: наценка поверх меню». Код `experience/` на общую модель пока не переведён.
- **Прототип и сервер не соединены.** `experience/` хранит всё в браузере и не вызывает API. Боевой виджет зрителя, который платформа ставит на страницу эфира, — часть MVP; его собирают из прототипа на API сервера (G20). Сервер реализует контракт из `api/`: платформа сама списывает токены и подтверждает вращение с суммой, вебхуки, WebSocket.

## Проверка

То же запускает CI: [`tests.yml`](.github/workflows/tests.yml) и [`return-control.yml`](.github/workflows/return-control.yml).

```sh
# модель цены, страница калькулятора и прототип интерфейсов
node --test calc/model.test.js calc/page.test.js experience/shared/store.test.mjs experience/embed/wheel.test.mjs experience/shared/variance.test.mjs experience/shared/host-theme.test.mjs experience/player/skins.test.mjs experience/demos/supply-demand/data.test.mjs
node experience/scripts/audit-variance.mjs

# сервер
cd server && npm ci && npm test

# эксперимент return-control (Python)
pip install -r experiments/return-control/requirements.txt
python -m unittest discover -s experiments/return-control -p 'test_*.py'
```

Прототип интерфейсов запускается локально: `python3 -m http.server 8774 --bind 127.0.0.1` из корня репозитория, затем `http://127.0.0.1:8774/experience/`. Подробности, сценарии и скриншоты — в [experience/README.md](experience/README.md) и [experience/CHANGES.md](experience/CHANGES.md).

## Страницы GitHub Pages

Работают, пока репозиторий публичный и в Settings → Pages выбрана ветка `main`, папка `/ (root)`.

- Документ: https://devmtsarev.github.io/wheel/docs/
- Калькулятор: https://devmtsarev.github.io/wheel/calc/ — принимает параметры в ссылке, формат описан в [calc/README.md](calc/README.md)
- Демо: https://devmtsarev.github.io/wheel/demo/ и галерея сценариев https://devmtsarev.github.io/wheel/experience/demos/
