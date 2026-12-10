# DEFENSE — Завдання 5: Компонентна архітектура

### 1. Намір і критерії (1–2 речення):
Мета — формалізувати архітектуру EasyRail як набір компонентів із чіткими межами, provided/required-інтерфейсами та залежностями, що інтегрує ланцюг моделей Завдань 1–3.
Критерій успіху — кожен компонент/залежність трасується до попередніх моделей (дані, вимоги, взаємодія, процес), межа системи чітка, provided/required-інтерфейси та порти визначені, топ-3 розбіжності зафіксовані.

---

### 2. Топ-3 розбіжності (модель Завдань 1–3 ↔ компонентна модель) + коміт-виправлення:

* **Розбіжність 1 (Auth Service — нова межа системи):**
  *Суть:* у Лаб 1 `users` була в Core ERD; у Лаб 2 туди додали `role`. У Лаб 5 `users · sessions · refresh_tokens` переїхали в окрему Auth DB, а Core зберігає лише `passengers` із soft reference `passengers.user_id → users.id`. Ролі тепер живуть в Auth DB і передаються як JWT claims через `IAuthClient` (gRPC).
  *Виправлення:* У `spec.md` розділ 4 фіксує Auth Service як окремий мікросервіс; розділ 8.4 (Розбіжність 1) описує наслідки: soft FK `passengers.user_id → users.id`, ролі — JWT claims, контракт `IAuth.validate(token) → {userId, role}`.


* **Розбіжність 2 (Notification / Trip Generation / Admin / Conductor — поза фокусом діаграми):**
  *Суть:* у Лаб 2-3 це були окремі модулі M3-ADM, M3-GEN, M4-NOTIF, M5-COND з окремими акторами. На діаграмі Лаб 5 вони не показані (фокус — Passenger checkout flow). SMTP викликається напряму з `Booking & Hold` через порт `pMail`.
  *Виправлення:* У `spec.md` розділ 1.2 (Out-of-Scope) явно фіксує ці компоненти як свідомо поза фокусом; розділ 8.4 (Розбіжність 2) описує, що повна система містить ці компоненти, але вони не входили в поточний фокус.


* **Розбіжність 3 (Worker boundaries — internal vs external):**
  *Суть:* у Лаб 3 `Ticket Generator Worker` був окремим зовнішнім асинхронним мікросервісом (`par`-блок), `Hold Expiration` — окремим cron-воркером. На діаграмі Лаб 5 `Ticket Worker` — internal компонент у Core System, а TTL-обробка інтегрована в `Booking & Hold`.
  *Виправлення:* У `spec.md` розділ 3 фіксує `PdfWorker` як internal компонент; розділ 8.4 (Розбіжність 3) описує, що це відображає інше розуміння меж: воркери як internal components vs external microservices.


---

### 3. Ключове рішення — які альтернативи зважив і чому обрав цю (ADR) + Межі сценаріїв:

* **Межі сценаріїв (System Scope — In-Scope vs Out-of-Scope):**
  - *В межах ядра (In-Scope):* Core System (UI, GW, InvSvc, UserSvc, BookSvc, PdfWorker, DAL, Core DB), Auth Service (окремий мікросервіс), зовнішні інтеграції (LiqPay, OAuth2/IdP, SMTP/Email), provided/required-інтерфейси, порти (`pWh`, `pPsp`, `pMail`, `pAuth`, `pOidc`).
  - *Поза межами ядра (Out-of-Scope):* Notification Worker (M4-NOTIF), Trip Generation Worker (M3-GEN), Admin Workspace (M3-ADM), Conductor Service (M5-COND) — свідомо поза фокусом діаграми; ПРРО (`REQ-EARS-UNC-01`) — `[OUT]` Post-v1; Nginx L7 Rate Limiting (`REQ-NFR-PERF-03`) — інфраструктурний рівень.
  - *Чому Auth винесено в окремий мікросервіс:* ізоляція секретів (паролі, refresh tokens, OAuth2/IdP) від бізнес-домену Core; незалежний deploy та масштабування; OAuth2/IdP належить Auth-сервісу, не Passenger-сервісу. Альтернатива (Auth у складі Core, варіант A) відкинута, бо змішує межі безпеки та бізнес-логіки.

---

### Перевірка — узгодженість із попередньою моделлю (як перевірив):

1. **Ланцюг моделей (Дані → Вимоги → UC → Sequence → Components):**
   Перевірку здійснено шляхом аудиту (розділ 8.1 `spec.md`): кожен компонент трасується до EARS-вимог, UC, сутностей ERD та учасників Sequence. Усі 10 сутностей ERD присутні в `PostgreSQL 16 (Core DB)`, крім `users`, які переїхали в `Auth DB`.

2. **Повне покриття ADR Завдання 1:**
   - ADR 001 (монотонний `stop_order`) → `InvSvc`, `BookSvc`;
   - ADR 002 (Lazy Evaluation) → `InvSvc`;
   - ADR 003 (Snapshot) → `BookSvc`;
   - ADR 004 (UUIDv7) → `DB`, `PdfWorker`;
   - ADR 005 (`timestamptz` UTC) → `DB`;
   - ADR 006 (State Machine) → `BookSvc`;
   - ADR 007 (`SKIP LOCKED`) → `DAL`, `BookSvc`;
   - ADR 008 (копійки INT) → `DB`, `BookSvc`.

3. **Аудит компонентів та інтерфейсів:**
   - `InvSvc` → UC-04, ADR 002;
   - `BookSvc` → UC-05..UC-09, UC-13..UC-15, ADR 003, 006, 007;
   - `UserSvc` → UC-10..UC-12, UC-16..UC-20;
   - `PdfWorker` → UC-15, ADR 003, 004;
   - `AuthSvc` → REQ-NFR-SEC-01;
   - `GW` → REQ-NFR-SEC-01, PERF-01, PERF-02, OBS-01.
   - Кожен provided-інтерфейс має required-споживача; кожен required-інтерфейс має provided-постачальника. Порти `pWh`, `pPsp`, `pMail`, `pAuth`, `pOidc` — єдині точки перетину межі; прямих «стрибків» через межу немає.