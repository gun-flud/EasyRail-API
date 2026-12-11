# DEFENSE — Завдання 5: Компонентна архітектура 

### 1. Що ми просили у AI та наш особистий внесок
Ми відповідали за візуальне й декларативне моделювання архітектури: сформували початковий запит (`docs/lab5/AI/1-prompt.md`), створили першу діаграму в `draw.io` (`57c6ac1`), а після зауважень `AI-CHECK` перевірили компонентну модель у декларативний PlantUML (`docs/lab5/diagrams/component_diagram.puml` + рендер), адаптували її під поточний стек через нову, додали ADR15, який затверджує, що перенос системи на мікросервісний Auth не підходить під нашу структуру,  та винесли майбутній мікросервісний варіант авторизації в `docs/lab5/diagrams_for_future_microservice_approach/`. 

---

### 2. Топ-3 розбіжності, які я знайшов і виправив у діаграмах
1. **Відмова від гіпотези з AuthService:** Була гіпотеза (`57c6ac1`) з створення `Auth Service`, який мав окрему `Auth DB` (`sessions`, `refresh_tokens`), що розходилося з `01_schema.sql`. Після звірювання з поточною системою повернув `Auth` всередину Core на спільну `Core DB` і виніс мікросервіс у `diagrams_for_future_microservice_approach/`. Комміт `66fc4d0`
2. **Декомпозиція бекенду:** у Лабі 4 бекенд був узагальнений як `EasyRail API`; у Лабі 5 він розділений на `Fastify API Gateway` та 3 доменні сервіси (`Inventory`, `Booking & Hold`, `Passenger & Auth`) за принципом єдиної відповідальності.
3. **Шар `Drizzle ORM & PgPool`:** додано окремий компонент `Data Access`, щоб відобразити реальну реалізацію транзакцій та `SKIP LOCKED` із `backend/src/db/` замість прямих викликів БД із сервісів.
4. **Зовнішні провайдери `SMTP` та `OAuth2`:** відправку листів (додану в Лабі 4) та ідентифікацію (`UC-01`) винесено за межу системи як зовнішні інтерфейси `IEmailSender` та `IOAuthIdentity`.

---

### 3. Ключове рішення
* **Один `Fastify API Gateway` на вході:** як REST від `Web Client`, так і асинхронний `IPaymentWebhook` від `LiqPay` проходять через єдиний edge-шар із Zod-валідацією та перевіркою `HMAC-SHA256`, не відкриваючи доменні сервіси назовні.
* **Замість дублювання авторизації та введення окремої `Auth DB` на етапі v1 я залишив `Auth` внутрішнім модулем `EasyRail Core System`** (та переніс мікросервісний підхід з `explanation.md` у `diagrams_for_future_microservice_approach/`, що додатково зафіксовано в `docs/lab1/adr/015-auth-in-core-vs-microservice.md`).

---

### 4. Як перевіряв
* **Дані (Лаба 1):** `Drizzle ORM & PgPool` інкапсулює роботу з таблицями `trips`, `seat_templates`, `ticket_segment`, `passengers` і гарантує `ADR 001..008`.
* **Вимоги (Лаба 2) та Взаємодія (Лаба 3):** `IRestApi`, `IWebSocketPush` і `IPaymentWebhook` покривають усі сценарії `UC-04..UC-15` та `model_1..4.mmd`.
* **Процес (Лаба 4):** `Booking & Hold Service` і `Ticket Generator Worker` реалізують жорсткий 10-хв TTL, ретраї та паралельну видачу квитка (PDF + WS + Email).
- Згенерував рендер із `docs/lab5/diagrams/component_diagram.puml` і візуально перевірив, що всі порти (`pWeb`, `pWh`, `pPsp`, `pMail`, `pOidc`), підписи інтерфейсів (`IAuth`, `IPdfGenerator`, `IDataAccess`) і залежності читабельні без перетинання стрілок.