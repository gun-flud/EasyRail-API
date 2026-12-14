# Специфікація архітектури: Компонентна модель EasyRail (Завдання 5)

**Артефакт діаграми:** `diagrams/component_diagram.puml`  
*(Не стосується нашої системи, але у майбутньому розглядали як варіант її масштабування `diagrams_for_future_microservice_approach/`.)*

---

## 1. Мета, межі та мої критерії прийняття

### 1.1. Мета
Формалізувати компонентну архітектуру EasyRail (компоненти, provided/required-інтерфейси, порти й межі), узгоджену з моделями Завдань 1–4 та фактичним стеком на `main`.

### 1.2. Межі (Scope)
* **In-Scope (`EasyRail Core System` — суцільна межа):** `Web Client (SPA)`, `Fastify API Gateway`, `Auth`, `Inventory`, `Passenger`, `Booking & Hold`, `Ticket Worker`, `Data Access (Drizzle / pg.Pool)`, `PostgreSQL 18 (Core DB)`.
* **Зовнішні системи:** `LiqPay Payment Gateway`, `SMTP / Email`, `OAuth2 / idP`.
* **Порти межі:** `pWeb` (вхід користувача), `pWh` (webhook LiqPay), `pPsp` (оплата в LiqPay), `pMail` (вихідна пошта), `pOidc` (автентифікація через gmail / apple Id).
* **Out-of-Scope:**
  * `Admin Workspace` (UC-21, 23, 24), `Trip Generation Worker` (UC-22), `Conductor Service` (UC-27), `Notification Worker` (UC-25, 26 — у checkout email іде через `pMail`), `Hold Expiration Worker` (TTL інтегровано в `Booking & Hold`).
  * Виділення `Auth` у мікросервіс (`sessions`, `refresh_tokens`, `OAuth2/IdP`) — свідомо винесено за межі v1 в `diagrams_for_future_microservice_approach/` (бо в Завданнях 1–2 немає UC/сутностей для IdP і сесій).
  * `ПРРО` (`REQ-EARS-UNC-01`), `Nginx Rate Limiting` (`REQ-NFR-PERF-03`), а також таблиці `refunds`/`system_logs` із `03_audit_and_refunds.sql` (не входять до ER Завдання 1).

### 1.3. Критерії прийняття (власні правила перевірки моделі)
1. Кожен перетин межі `EasyRail Core System` проходить виключно через порт (`pWeb`, `pWh`, `pPsp`, `pMail`, `pOidc`), без прямих «стрибків».
2. Усі provided/required-інтерфейси мають постачальника і споживача, підписані на діаграмі (`IPdfGenerator`, `IAuth` тощо) і не мають «висячих» ліній (`PdfService` використовує `IDataAccess` для збереження `pdf_url`).
3. Відповідальність сервісів відповідає UC: `UC-17..19` (відмова від холда й повернення) належать `Booking & Hold`, а `Passenger` керує лише попутниками без auth.
4. Назви сутностей і стек збігаються з `main` та Завданням 1 (`PostgreSQL 18`, `Drizzle + pg.Pool`(цільовий DAL за README та PR #19), `carriage_type_list`, `seat_templates_list`, `users`, `ticket_segment` із колонкою `payment_transaction_id`).

---

## 2. Компоненти, інтерфейси та порти

| Компонент | Шар | Provided | Required | Відповідальність |
| :--- | :--- | :--- | :--- | :--- |
| `UI` Web Client (SPA) | UI | — | `IRestAPI`, `IWebSocketPush` | Пошук, схема вагона, таймер 10:00, кабінет (через `pWeb`) |
| `GW` Fastify API Gateway | API | `IRestAPI`, `IWebSocketPush` | `IAuth`, `IInventoryService`, `IPassengerService`, `IBookingService` | Zod-валідація, перевірка JWT через `IAuth`, маршрутизація, WebSocket |
| `Auth` | Service | `IAuth` | `IDataAccess` | Логін, JWT sign/verify на спільній Core DB (`users`) |
| `InvService` Inventory | Service | `IInventoryService` | `IDataAccess` | Lazy Evaluation місць (ADR 002), інтервали `max < min` |
| `PasService` Passenger | Service | `IPassengerService` | `IDataAccess` | Збережені попутники (`passengers`), без auth |
| `BookService` Booking & Hold | Service | `IBookingService` | `IDataAccess`, `IPdfGenerator`, `pPsp`, `pMail` | Холд 10 хв, `SKIP LOCKED`, Snapshot (ADR 003), оплата, повернення (`UC-17..19`) |
| `PdfService` Ticket Worker | Worker | `IPdfGenerator` | `IDataAccess` | Генерація PDF з QR (`UUIDv7`) та збереження `pdf_url` |
| DAL Data Access (`Drizzle` / `pg.Pool`) | DAL | `IDataAccess` | — | `pg.Pool`, транзакції, `FOR UPDATE SKIP LOCKED` |
| `CoreDB` PostgreSQL 18 | DB | — | — | `users`, `passengers`, `stations`, `stops`, `routes`, `trips`, `carriages`, `carriage_type_list`, `seat_templates_list`, `ticket_segment` (кол. `payment_transaction_id`) |

**Порти межі:** `pWeb` (`Passenger -> UI`, HTTPS/WSS), `pWh` (`LiqPay -> GW`, HTTPS POST HMAC-SHA256), `pPsp` (`BookService -> LiqPay`, HTTPS), `pMail` (`BookService -> SMTP`, SMTP TCP), `pOidc` (`AuthService -> OAuth2` OIDC).

---

## 3. Аудит трасування до попередніх моделей (Завдання 1–4)

| Компонент | Завдання 1 (ERD / ADR) | Завдання 2 (EARS / UC) | Завдання 3 (Sequence) | Завдання 4 (BPMN) |
| :--- | :--- | :--- | :--- | :--- |
| `UI` | — | `UC-01..04, 16, 20`; `ST-03, NFR-SEC-01` | `Web Client` | Пул `Passenger / Web Client` |
| `GW` | — | `UC-04..15`; `NFR-SEC-01, PERF-01..02, OBS-01` | `Fastify API Gateway` | `EasyRail API` (HTTP, вебхук, WS) |
| `Auth` | `users`; ADR 010 | `NFR-SEC-01` | Передумова JWT (`UC-05+`) | Передумова авторизації |
| `InvService` | `seat_templates_list`, `ticket_segment`; ADR 002 | `UC-04`; `ST-01, UW-02, UB-03` | `Booking Service` (`model_1`) | `EasyRail API` (перевірка місць) |
| `PasService` | `passengers`; ADR 010 | `UC-10..12, 16, 20`; `EV-03, ST-03` | `Booking Service` (`model_3` opt) | `EasyRail API` (попутник) |
| `BookService` | `ticket_segment` (кол. `payment_transaction_id`), `trips`; ADR 003, 006, 007 | `UC-05..09, 13..15, 17..19`; `EV-01,02,04, UW-01,03` | `Booking Service`, `Bank` (`model_2..4`) | `EasyRail API` + `Hold Expiration` (`PT10M`, оплата) |
| `PdfService` | `ticket_segment.pdf_url`; ADR 004 | `UC-15`; `EV-02 (PDF)` | `Ticket Generator Worker` (`model_4` par) | `Ticket Generator Worker` (`fork/join`) |
| `DAL` / `CoreDB` | Усі 10 сутностей ERD; ADR 001–008 | `NFR-REL-01, UB-01..05` | `PostgreSQL Database` | `PostgreSQL` |