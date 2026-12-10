# Специфікація архітектури: Компонентна модель EasyRail (Завдання 5)

**Проєкт:** EasyRail — високонадійна розподілена система залізничного бронювання
**Артефакт діаграми:** `message1.html` (HTML-рендер компонентної діаграми; варіант B — Auth як окремий мікросервіс)
**Тема:** Компонентна архітектура — компоненти, provided/required-інтерфейси, межі системи, зовнішні інтеграції

---

## 1. Контекст, мета та межі аналізу

### 1.1. Мета
Формалізувати архітектуру EasyRail як набір компонентів із чіткими межами, provided/required-інтерфейсами та залежностями, що інтегрує ланцюг моделей Завдань 1–3 (дані → вимоги → взаємодія → процес).

### 1.2. Межі (Scope)

**In-Scope:**
- Core System: UI, API Gateway, доменні сервіси (Inventory, Passenger, Booking & Hold), Ticket Worker, Data Access, Core DB.
- Auth Service як окремий мікросервіс із власною БД (варіант B).
- Зовнішні інтеграції: LiqPay, OAuth2/IdP, SMTP/Email.
- Provided/required-інтерфейси між компонентами.
- Порти на межі системи (`pWh`, `pPsp`, `pMail`, `pAuth`, `pOidc`).

**Out-of-Scope (свідомо поза фокусом діаграми):**
- `Notification Worker` (M4-NOTIF, UC-25/26) — на діаграмі SMTP викликається з `Booking & Hold` через порт `pMail`; повний Notification Worker залишається окремим компонентом повної системи, але не показаний у фокусі checkout flow.
- `Trip Generation Worker` (M3-GEN, UC-22) — не показаний.
- `Admin Workspace` (M3-ADM, UC-21/23/24) — не показаний.
- `Conductor Service` (M5-COND, UC-27) — не показаний.
- `Hold Expiration Worker` — TTL-обробка інтегрована в `Booking & Hold (TTL · SKIP LOCKED)`.
- `ПРРО` (`REQ-EARS-UNC-01`) — `[OUT]` Post-v1 Backlog.
- `Nginx L7 Rate Limiting` (`REQ-NFR-PERF-03`) — інфраструктурний рівень, поза компонентною моделлю додатка.

---

## 2. Огляд архітектури — межі системи

Система складається з **двох чітко розмежованих меж** та **трьох зовнішніх систем**:

| Межа | Тип | Призначення |
| :--- | :--- | :--- |
| **EasyRail Core System** | solid border | Купівля квитка, кабінет, адмінка, сповіщення, контроль посадки (фокус — Passenger checkout flow) |
| **Auth Service** | dashed border (separate deploy) | Логін, JWT sign/verify, refresh tokens, OAuth2/IdP |
| **External** | поза межами | LiqPay (Payment), OAuth2/IdP (Identity), SMTP/Email (Notifications) |

Ключове архітектурне рішення: **Auth — окремий мікросервіс із власною БД**. Core System валідовує JWT через `IAuthClient` (gRPC) → Auth Service. OAuth2/IdP належить Auth-сервісу, не Passenger-сервісу.

---

## 3. Компоненти Core System

| ID | Компонент | Шар | Відповідальність | Provided | Required | Трасування |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| `UI` | Web Client (SPA) | UI | Checkout · Account · Booking; рендер схеми вагона, таймер 10:00, WebSocket-пуші | — | `IRestAPI`, `IWebSocketPush` | UC-01..UC-04, UC-16, UC-20; REQ-EARS-ST-03, REQ-NFR-SEC-01 |
| `GW` | Fastify API Gateway | API | Валідація DTO (Zod), JWT через `IAuthClient`, маршрутизація, перетворення винятків у HTTP-статуси | `IRestAPI`, `IWebSocketPush` | `IInventoryService`, `IPassengerService`, `IBookingService`, `IAuthClient` | UC-04..UC-15; REQ-NFR-SEC-01, PERF-01, PERF-02, OBS-01 |
| `InvSvc` | Inventory Service | Service | Lazy Evaluation місць (ADR 002), перевірка перетину інтервалів `max < min` | `IInventoryService` | `IDataAccess` | UC-04; REQ-EARS-ST-01, UW-02, UB-03; ADR 002 |
| `BookSvc` | Booking & Hold Service | Service | 10-хв холд, TTL, `SKIP LOCKED`, Snapshot (ADR 003), вебхук LiqPay, refund, email-out | `IBookingService` | `IDataAccess`, `IPdfGenerator`, `pWh`, `pPsp`, `pMail` | UC-05..UC-09, UC-13..UC-15; REQ-EARS-EV-01, EV-02, EV-04, UW-01, UW-03, ST-01, ST-02; ADR 003, 006, 007 |
| `UserSvc` | Passenger Service | Service | Автозбереження попутника, профіль, історія поїздок; **без auth** (auth — в Auth Service) | `IPassengerService` | `IDataAccess` | UC-10..UC-12, UC-16..UC-20; REQ-EARS-EV-03, ST-03 |
| `PdfWorker` | Ticket Worker | Worker | Генерація PDF-квитка з QR-кодом (`UUIDv7`) | `IPdfGenerator` | `IDataAccess` | UC-15; REQ-EARS-EV-02 (PDF) |
| `DAL` | Drizzle ORM & PgPool | Data Access | Транзакції, `FOR UPDATE SKIP LOCKED`, connection pooling | `IDataAccess` | — | REQ-NFR-REL-01; ADR 007 |
| `DB` | PostgreSQL 16 (Core DB) | DB | `trips`, `ticket_segment`, `passengers`, `stations`, `routes`, `stops`, `carriages`, `carriage_type`, `seat_templates`, `payment_transaction_id` | — | — | ERD Завдання 1; ADR 001–008 |

---

## 4. Auth Service (окремий мікросервіс)

| ID | Компонент | Шар | Відповідальність | Provided | Required |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `AuthSvc` | Auth Service | Service | Login, JWT sign/verify, refresh tokens, OAuth2/IdP | `IAuth` | `AuthDAL`, `pOidc` |
| `AuthDAL` | Drizzle / pg (Auth) | Data Access | Транзакції Auth DB | — | `AuthDB` (dependency) |
| `AuthDB` | PostgreSQL — Auth DB | DB | `users`, `sessions`, `refresh_tokens` | — | — |

**Контракт `IAuth` (gRPC):** `validate(token) → {userId, role}`, де `role ∈ {PASSENGER, ADMIN, CONDUCTOR}`. На боці Gateway реалізується через `IAuthClient`.

**Наслідок для Core:** `users` більше не в Core DB. `passengers.user_id` — soft reference (без FK через межу БД). Ролі передаються як JWT claims.

---

## 5. Зовнішні інтеграції

| ID | Система | Тип | Напрям | Трасування |
| :--- | :--- | :--- | :--- | :--- |
| `LiqPay` | LiqPay Payment Gateway | External | `pPsp` (out), `pWh` (in) | UC-13, UC-14, UC-18; REQ-EARS-EV-02, EV-04; REQ-NFR-REL-02 |
| `OAuth` | OAuth2 / IdP | External | `pOidc` (out) | REQ-NFR-SEC-01 |
| `SMTP` | SMTP / Email | External | `pMail` (out) | UC-25, UC-26; REQ-EARS-EV-08, OP-02 |
| `ПРРО` | ДПС (фіскалізація) | External, `[OUT]` | — | REQ-EARS-UNC-01 (Post-v1) |

---

## 6. Provided / Required інтерфейси (матриця)

| Інтерфейс | Provided by | Required by | Контракт (скорочено) |
| :--- | :--- | :--- | :--- |
| `IRestAPI` | `GW` | `UI` | REST endpoints `/api/v1/*` |
| `IWebSocketPush` | `GW` | `UI` | `TICKET_ISSUED`, `PAYMENT_FAILED`, `PAYMENT_SUCCESS` |
| `IInventoryService` | `InvSvc` | `GW` | `getSeatMap(tripId, carriageId, from, to)` |
| `IBookingService` | `BookSvc` | `GW` | `reserveHold(...)`, `checkout(...)`, `processWebhook(...)`, `refund(...)` |
| `IPassengerService` | `UserSvc` | `GW` | `saveCompanion(...)`, `getHistory(userId)` |
| `IDataAccess` | `DAL` | `InvSvc`, `BookSvc`, `UserSvc` | `transaction(fn)`, `query(sql)`, `SKIP LOCKED` |
| `IPdfGenerator` | `PdfWorker` | `BookSvc` | `render(ticketId) → pdfUrl` |
| `IAuth` | `AuthSvc` | `GW` (via `IAuthClient`) | `validate(token) → {userId, role}` |

---

## 7. Порти на межі системи

| Порт | Межа | Напрям | Протокол / Взаємодія |
| :--- | :--- | :--- | :--- |
| `pWh` | Core System (top) | LiqPay → GW | HTTPS POST, `HMAC-SHA256` |
| `pPsp` | Core System (right) | BookSvc → LiqPay | HTTPS (create payment session) |
| `pMail` | Core System (bottom-right) | BookSvc → SMTP | SMTP(TCP) |
| `pAuth` | Між Core та Auth | GW ↔ AuthSvc | gRPC (`IAuth`) |
| `pOidc` | Auth Service (right) | AuthSvc → OAuth2/IdP | OIDC |

---

## 8. Аудит трейсабіліті

### 8.1. Компонент → вимога → UC → ERD → Sequence

| Компонент | Вимога (Завдання 2) | UC (Завдання 2) | Сутність ERD (Завдання 1) | Учасник Sequence (Завдання 3) |
| :--- | :--- | :--- | :--- | :--- |
| `InvSvc` | REQ-EARS-ST-01, UW-02, UB-03 | UC-04 | `seat_templates`, `ticket_segment` | `Svc`, `DB` |
| `BookSvc` | REQ-EARS-EV-01, EV-02, EV-04, UW-01, UW-03, ST-01, ST-02 | UC-05..UC-09, UC-13..UC-15 | `ticket_segment`, `trips`, `payment_transaction_id` | `Svc`, `DB`, `Bank` |
| `UserSvc` | REQ-EARS-EV-03, ST-03 | UC-10..UC-12, UC-16..UC-20 | `passengers` | `Svc`, `DB` |
| `PdfWorker` | REQ-EARS-EV-02 (PDF) | UC-15 | `ticket_segment.pdf_url` | `PDF` |
| `DAL` | REQ-NFR-REL-01 | — | всі таблиці Core DB | `DB` |
| `DB` | ADR 001–008 | — | всі 10 сутностей ERD | `DB` |
| `AuthSvc` | REQ-NFR-SEC-01 | (передумова для авторизованих UC) | `users`, `sessions`, `refresh_tokens` | — (не в фокусі Лаб 3) |
| `GW` | REQ-NFR-SEC-01, PERF-01, PERF-02, OBS-01 | всі UC | — | `API` |
| `UI` | REQ-EARS-ST-03, NFR-SEC-01 | всі UI-UC | — | `UI` |

### 8.2. Перевірка межі системи

- **Core System** (solid border) містить усе, що реалізує бізнес-логіку купівлі квитка, кабінету, адмінки, сповіщень, контролю посадки.
- **Auth Service** (dashed border, separate deploy) — окрема межа з власною БД.
- **Зовнішні системи** (LiqPay, OAuth2/IdP, SMTP) — поза межами Core; взаємодія через порти `pPsp`, `pWh`, `pMail`, `pOidc`.
- **Межа чітка**: жоден компонент Core не звертається до Auth DB напряму; тільки через `IAuth` (gRPC) через порт `pAuth`.

### 8.3. Перевірка provided/required

- Кожен provided-інтерфейс має щонайменше одного required-споживача (перевірено в таблиці 6).
- Кожен required-інтерфейс має рівно одного provided-постачальника (крім `IAuth`, який provided by `AuthSvc` і required by `GW`).
- Порти `pWh`, `pPsp`, `pMail`, `pAuth`, `pOidc` — єдині точки перетину межі; прямих «стрибків» через межу немає.

### 8.4. Топ-3 розбіжності (моделі 1–3 ↔ компонентна модель) + коміт-виправлення

**Розбіжність 1: Auth Service — нова межа системи (`users` переїхав у Auth DB).**
*Суть:* у Лаб 1 `users` була в Core ERD; у Лаб 2 туди додали `role`. У Лаб 5 `users · sessions · refresh_tokens` переїхали в окрему Auth DB, а Core зберігає лише `passengers` із soft reference `passengers.user_id → users.id`. Наслідок: ролі (PASSENGER/ADMIN/CONDUCTOR) тепер живуть в Auth DB і передаються як JWT claims через `IAuth.validate()`.
*Виправлення:* у `spec.md` розділ 4 фіксує Auth Service як окремий мікросервіс; розділ 8.4 описує наслідки (soft FK, ролі — JWT claims, контракт `IAuth.validate()`).
*(Коміт: `refactor(arch): extract auth into separate microservice boundary with own DB`)*

**Розбіжність 2: Notification / Trip Generation / Admin / Conductor — поза фокусом діаграми.**
*Суть:* у Лаб 2-3 це були окремі модулі M3-ADM, M3-GEN, M4-NOTIF, M5-COND з окремими акторами. На діаграмі Лаб 5 вони не показані (фокус — Passenger checkout flow). SMTP викликається напряму з `Booking & Hold` через `pMail`.
*Виправлення:* у `spec.md` розділ 1.2 (Out-of-Scope) явно фіксує ці компоненти як свідомо поза фокусом; розділ 8.4 описує, що повна система містить ці компоненти, але вони не входили в поточний фокус.
*(Коміт: `docs(arch): note out-of-focus components (notification, admin, conductor, trip-gen)`)*

**Розбіжність 3: Worker boundaries — internal vs external.**
*Суть:* у Лаб 3 `Ticket Generator Worker` був окремим зовнішнім асинхронним мікросервісом (`par`-блок), `Hold Expiration` — окремим cron-воркером. На діаграмі Лаб 5 `Ticket Worker` — internal компонент у Core System, а TTL-обробка інтегрована в `Booking & Hold`.
*Виправлення:* у `spec.md` розділ 3 фіксує `PdfWorker` як internal компонент; розділ 8.4 описує, що це відображає інше розуміння меж: воркери як internal components vs external microservices.
*(Коміт: `docs(arch): align worker boundaries with component model (internal vs external)`)*

---

## 9. Висновок

Компонентна модель інтегрує весь ланцюг моделей Завдань 1–3:
- **Дані (Завдання 1):** усі 10 сутностей ERD присутні в `PostgreSQL 16 (Core DB)`, крім `users`, які переїхали в `Auth DB`.
- **Вимоги (Завдання 2):** кожен компонент трасується до EARS-вимог та UC (розділ 8.1).
- **Взаємодія (Завдання 3):** учасники sequence-діаграм (`UI`, `API`, `Svc`, `DB`, `Bank`, `PDF`) відповідають компонентам (`UI`, `GW`, `InvSvc`/`BookSvc`/`UserSvc`, `DB`, `LiqPay`, `PdfWorker`).
- **Процес:** межі Core System та Auth Service чіткі; зовнішні інтеграції винесені за межі; provided/required-інтерфейси та порти визначені.