# Специфікація бізнес-процесу: Бронювання та купівля залізничного квитка

## 1. Межі та вибір форми моделювання
* **Деталізовані прецеденти (Лаба 2):** `UC-04 .. UC-15` (вибір вагона та місць, 10-хв холд, дані пасажира/попутника, чекаут, оплата LiqPay, видача квитка).
* **Передумова та межі (`Out-of-Scope`):** пасажир уже автентифікований і обрав рейс (`UC-01..UC-03`). Поза межами процесу: особистий кабінет, добровільна відмова й повернення квитків (`UC-16..UC-20`), адмін-панель, генерація поїздів, нагадування та валідація провідником (`UC-21..UC-27`).
* **Обрана форма — BPMN 2.0 (4 послідовні етапи одного наскрізного процесу):**
  1. [`process_1_seat_map.bpmn`](diagrams/process_1_seat_map.bpmn) — вибір вагона та розрахунок вільних місць (`UC-04`);
  2. [`process_2_seat_hold.bpmn`](diagrams/process_2_seat_hold.bpmn) — 10-хв холд із перевіркою ліміту й колізій (`UC-05..07`);
  3. [`process_3_checkout.bpmn`](diagrams/process_3_checkout.bpmn) — дані пасажира/попутника й чекаут із `410` / `502` (`UC-08, 10..12`);
  4. [`process_4_payment_issuance.bpmn`](diagrams/process_4_payment_issuance.bpmn) — webhook LiqPay, таймер TTL, `EXPIRED` і паралельна видача (`UC-09, 13..15`).
  * Використано **одну декларативну нотацію (BPMN 2.0)** без змішування. Декомпозиція на 4 діаграми відповідає 4 сценаріям Лаби 3 (`model_1..4.mmd`) та зберігає читабельність пулів (`Pools`), `Message Flow`, `Event-Based Gateway` і `Parallel Fork/Join`.

## 2. Учасники (Пули, Доріжки та Data Store)
1. **`Passenger`** (зовнішній Black-Box пул) — обирає вагон і місце, заповнює дані, проходить 3D-Secure, отримує сповіщення та квиток.
2. **`EasyRail System`** (основний пул, 3 доріжки + `Data Store: PostgreSQL Database` `DS_Postgres1..4`):
   * `Web Client` — UI схеми вагона, 10-хв таймер, форма пасажира/попутника, редірект на LiqPay, прийом WebSocket;
   * `EasyRail API` — Lazy Evaluation (`ADR 002`), ліміт 1 холда (`UC-07`), `SKIP LOCKED` (`ADR 007`), перевірка TTL (600s), сесія оплати, `HMAC-SHA256`, Snapshot (`PAID`, `ADR 003`), `EXPIRED`, Email;
   * `PDF Worker` — генерація PDF-квитка з QR-кодом (`UUIDv7`).
3. **`LiqPay (Payment Processor)`** (зовнішній Black-Box пул) — приймає запит на платіжну сесію й надсилає асинхронний webhook.

## 3. Кроки, розгалуження та паралельність
1. **Вибір вагона (`process_1`):** `P1_Start` → `GET /seats` → `Calc Available Seats` (`DS_Postgres1`). **XOR (`P1_GWSeats`):** якщо `Sold Out` — сповіщення `P1_ShowSoldOut` і цикл повернення в `P1_LoopMerge` для вибору іншого вагона (або завершення пошуку на боці клієнта); якщо місця є — рендер схеми (`P1_RenderMap`) → `P1_End` (`Ready for Seat Selection`).
2. **Холд на 10 хв (`process_2`):** `P2_Start` → вибір місця №14 (`POST /holds`) → перевірка `count < 1` (`P2_CheckLimit`). **XOR 1 (`P2_GWLimit`):** при `count >= 1` — `409 Hold Limit` → `P2_EndLimit`. **XOR 2 (`P2_GWConflict`):** перевірка перетинів через `SKIP LOCKED` (`P2_LockSeat`); при `409 Conflict` — `P2_RefreshMap` і цикл повторного вибору через `P2_LoopMerge`; якщо вільно — створення `HELD` (`P2_CreateHold`, строгий TTL 10 хв) → запуск таймера (`P2_StartTimer`) → `P2_EndHold`.
3. **Анкета, попутник і чекаут (`process_3`):** `P3_Start` → введення даних (`P3_EnterData`) → **XOR (`P3_GWComp`):** опційно збереження в `passengers` (`P3_SaveComp`) → `POST /checkout` (`P3_ClickPay`). **XOR (`P3_GWTTL`):** при `TTL <= 0` — запис `EXPIRED` (`P3_SetExp`), показ `410 Gone` (`P3_Show410`) → `P3_End410`. При `TTL > 0` — `Create Payment Session (LiqPay)` (`P3_CreatePay`). **XOR (`P3_GWLiqPay`):** при `503 / Timeout` — показ `502` (`P3_Show502`) і цикл повтору в межах TTL; при `OK (paymentUrl)` — редірект на 3D-Secure → `P3_EndOk`.
4. **Оплата LiqPay та видача квитка (`process_4`):** `P4_Start` → **`Event-Based Gateway` (`P4_GWWait`)**:
   * *Таймер `P4_CatchTimer` (`10-min TTL Elapsed`):* якщо LiqPay мовчить 10 хв → `Set EXPIRED & Release Seat` (`P4_SetExp`) → `Notify Passenger` (`P4_NotifyExp`) → `P4_EndExp`.
   * *Повідомлення `P4_CatchWebhook`:* `Verify HMAC-SHA256 & Payment Status` (`P4_VerifyHMAC`) → **XOR (`P4_GWPay`):**
     * `FAILURE` → перевірка залишку TTL (`P4_CheckTTL` / `P4_GWRetry`): при `TTL > 0` — `WS: PAYMENT_FAILED (Retry)` (`P4_WSRetry`) → `P4_EndRetry` (пасажир ініціює повторний чекаут з `process_3` у межах чинного холда); при `TTL <= 0` — `P4_SetExp` → `P4_EndExp`.
     * `SUCCESS` → `Freeze Snapshot (PAID, ADR 003)` (`P4_Snapshot`) → **`Parallel Fork` (`P4_Fork`):** одночасно `WS: TICKET_ISSUED & Show QR/PDF` (`P4_WSOk`), `Send Ticket via Email` (`P4_Email`) та `Generate PDF Ticket with QR (UUIDv7)` (`P4_PDF`) → **`Parallel Join` (`P4_Join`)** → `P4_EndOk`.

## 4. Таблиця повідомлень (`Message Flow`)
| Повідомлення (`Message Flow`) | Відправник → Отримувач | Реакція на відповідь / відсутність відповіді |
| :--- | :--- | :--- |
| `Select trip & carriage` (`P1_MF1`) / `Sold Out Alert` (`P1_MF2`) / `Display free seats` (`P1_MF3`) | `Passenger` ↔ `Web Client` | Старт пошуку місць; при `Sold Out` — пропозиція обрати інший вагон; при наявності місць — перехід до вибору крісла. |
| `Click seat #14` (`P2_MF1`) / `409 Alerts` (`P2_MF2..3`) / `Show 10:00 Timer` (`P2_MF4`) | `Passenger` ↔ `Web Client` | При `count >= 1` (`409`) — зупинка (`P2_EndLimit`); при колізії (`409`) — оновлення схеми; при успіху — старт таймера 10 хв. |
| `Submit passenger info` (`P3_MF1`) / `410` (`P3_MF2`) / `502` (`P3_MF3`) / `Redirect` (`P3_MF4`) | `Passenger` ↔ `Web Client` | При `TTL <= 0` — `EXPIRED` + `410`; при `503/Timeout` — `502` і повтор у межах TTL; при `OK` — перехід у 3D-Secure. |
| `Create payment session` (`P3_MF5`) | `EasyRail API` → `LiqPay` | Повернення `paymentUrl` або гілка `503/Timeout` у `P3_GWLiqPay` (холд `HELD` зберігається до спливу TTL). |
| `POST /payments/webhook` (`P4_MF1`) | `LiqPay` → `EasyRail API` | `SUCCESS` → `PAID` + Fork; `FAILURE` → `P4_WSRetry` або `EXPIRED`; **без відповіді 10 хв** — `P4_CatchTimer` → `P4_SetExp` (`EXPIRED`). |
| `WS: PAYMENT_FAILED` (`P4_MF2`), `WS: TICKET_ISSUED` (`P4_MF3`), `Email` (`P4_MF4`), `Hold Expired` (`P4_MF5`) | `Web Client` / `EasyRail API` → `Passenger` | Інформування без блокування серверного `PAID` (fire-and-forget); дублювання електронного квитка на пошту. |

## 5. Аудит якості, узгодженості та критерії прийняття
* **Повнота й досяжність:** у 4 етапах сумарно 57 вузлів потоку (+ 4 `DS_Postgres`), 17 `Message Flow` і 8 `EndEvent`: 3 міждіаграмні переходи (`P1_End` → `P2_Start`, `P2_EndHold` → `P3_Start`, `P3_EndOk` → `P4_Start`), 1 вихід на клієнтський повтор чекауту (`P4_EndRetry` → `process_3`) і 4 бізнес-фінали (`P2_EndLimit`, `P3_End410`, `P4_EndExp`, `P4_EndOk`). Усі вузли досяжні; зворотні цикли (`P1_ShowSoldOut`, `P2_RefreshMap`, `P3_Show502`) у UI чекають на повторну дію користувача або обмежені 10-хв TTL; 3 гілки `P4_Fork` сходяться в `P4_Join`.
* **Звірка з Лаб 1–3:** маршрути API та статуси `HELD`, `PAID`, `EXPIRED` узгоджені з `model_1..4.mmd` (`price` в цілих копійках, `UUIDv7`, `SKIP LOCKED`, `TTL = 600s`, `max(from) < min(to)`).
* **Топ-3 розбіжності / спрощення:**
  1. **Ролі й БД:** `Fastify API Gateway` та `Booking Service` з Лаби 3 об'єднано в `EasyRail API`; `PostgreSQL` винесено в `Data Store`; таймер `EXPIRED` реалізовано через `P4_CatchTimer` (концептуально `ADR 007`).
  2. **Поведінка при `FAILURE` та мовчанні LiqPay:** на відміну від `model_4.mmd`, додано `P4_CatchTimer` на 10 хв та гілку ретраю при `FAILURE` з `TTL > 0` (`P4_EndRetry` передає керування назад на чекаут у UI).
  3. **Технічні відповіді та `Email`:** відмова при невалідному `HMAC-SHA256` (`403`) і відповідь `200 OK` банку (`ADR 014`) інкапсульовані в `P4_VerifyHMAC` без окремих гілок; `P4_Email` відправляє лист-підтвердження з посиланням на квиток за `ticketId`, не чекаючи генерації файлу в `P4_PDF`.