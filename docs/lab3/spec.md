# Специфікація динаміки взаємодії: Use Case «Купівля залізничного квитка» 

---

## 1. Контекст, мета та межі аналізу

### 1.1. Обґрунтування вибору Use Case
У Завданні 2 було сформовано та декомпозовано 27 прецедентів системи EasyRail. Для детального моделювання динаміки внутрішньої взаємодії обрано центральний, найбільш критичний та транзакційно навантажений Use Case системи — **«Купівля залізничного квитка»** (об'єднує прецеденти `UC-04 .. UC-15`). 

Саме цей прецедент:
1. Задіює максимальну кількість архітектурних рішень (ADR 001..008 із Завдання 1);
2. Працює в умовах високої конкуренції за ресурси (гонка запитів за одне крісло на пересічних станціях маршруту);
3. Включає взаємодію із зовнішньою платіжною системою (LiqPay) за асинхронною моделлю Webhook;
4. Реалізує скінченну машину станів квитка (`HELD -> PAID` або `HELD -> EXPIRED`) та збереження незмінного фінансового зліпка (Snapshot Pattern).

### 1.2. Декомпозиція Use Case на 4 цільові сценарії
Відповідно до вимог Завдання 3, єдиний великий процес покупки розділено на **4 деталізовані та самодостатні сценарії**, кожен з яких покривається окремою Sequence-діаграмою з комбінованими фрагментами (`alt`, `opt`, `loop`, `break`, `par`):

1. **Сценарій 1 (`UC-04`):** Розрахунок доступності місць у вагоні на льоту (Lazy Evaluation);
2. **Сценарій 2 (`UC-05, 06, 07`):** Бронювання місця (Холд на 10 хв) із циклом повторного вибору (`loop`) та захистом від гонки запитів;
3. **Сценарій 3 (`UC-10, 11, 12, 08`):** Введення даних пасажира, автозбереження попутника (`opt`) та чекаут із перевіркою таймауту холда;
4. **Сценарій 4 (`UC-13, 14, 15, 09`):** Обробка банківського вебхука, фіксація фінансового Snapshot, видача PDF-квитка або вивільнення місця.

---

## 2. Учасники взаємодії (Participants & Lifelines)

Усі учасники на діаграмах послідовності строго відповідають фізичній архітектурі системи, сервісному шару та таблицям реляційної моделі даних (Завдання 1):

| Учасник (Lifeline ID) | Роль в архітектурі | Відповідність сутностям ERD (Завдання 1) | Опис зони відповідальності |
| :--- | :--- | :--- | :--- |
| **`P: Passenger`** | Кінцевий користувач (Актор) | `users`, `passengers` | Авторизований пасажир, який здійснює вибір місця, введення даних та оплату. |
| **`UI: Web Client`** | Фронтенд (SPA / Mobile) | — | Клієнтський інтерфейс, рендерить схему вагона, таймер зворотного відліку 10:00 та повідомлення про помилки. |
| **`API: Fastify API Gateway`** | Контролер / API Gateway | — | Точка входу: валідація DTO, аутентифікація JWT, маршрутизація та перетворення винятків у HTTP-статуси. |
| **`Svc: Booking Service`** | Сервісний шар бізнес-домену | — | Інкапсулює бізнес-правила: перевірку перетину станцій ($\max < \min$), ліміт холдів, розрахунок цін та підпис HMAC. |
| **`DB: PostgreSQL Database`** | Рівень збереження даних | `ticket_segment`, `trips`, `carriages`, `seat_templates`, `passengers` | Забезпечує ACID-транзакції, блокування `FOR UPDATE SKIP LOCKED`, збереження холдів та заморожування Snapshot. |
| **`Bank: LiqPay Payment Gateway`** | Зовнішня платіжна система | — | Захищений еквайринг (PCI DSS), проводить 3D-Secure та надсилає підписані вебхуки. |
| **`PDF: Ticket Generator Worker`** | Асинхронний мікросервіс | `ticket_segment.pdf_url` | Фоновий воркер для генерації бінарних PDF-квитків із криптографічним QR-кодом (`UUIDv7`). |

---

## 3. Сценарій 1: Запит схеми вагона та розрахунок вільних місць (UC-04)

### 3.1. Опис та передумови (Preconditions)
* **Прецедент:** UC-04: Вікно вибору вагона, кількості місць та розташування.
* **Передумови:** Пасажир обрав рейс (	ripId), вказав станцію посадки (станція 1) та станцію висадки (станція 4).
* **Суть сценарію:** Реалізація **ADR 002 (Lazy Evaluation місць)**. Система не зберігає статичний інвентар фізичних крісел на кожен відрізок колії, а вираховує вільні місця на льоту шляхом віднімання зайнятих сегментів (	icket_segment у статусах HELD або PAID, для яких max(from_1, from_2) < min(to_1, to_2)) від загального шаблону вагона (seat_templates). Процес спроєктовано як цикл перегляду вагонів (loop Carriage Browsing and Seat Inspection) із виходом при знаходженні вагона з вільними місцями (reak) або повторним переглядом іншого вагона при заповненості (opt [continue]).

### 3.2. Покроковий перебіг взаємодії
1. **Ітеративний цикл вибору вагона (loop Carriage Browsing and Seat Inspection):**
   * Пасажир обирає рейс та конкретний вагон (	ripId, carriageId, stations: [1..4]).
   * Web Client надсилає запит на мапу місць: GET /api/v1/trips/{tripId}/carriages/{carriageId}/seats?from=1&to=4.
   * Fastify API Gateway делегує розрахунок у Booking Service.
   * Booking Service виконує розрахунок за шаблоном вагона та зайнятими відрізками з БД (ADR 002).
   * **Гілка успіху (reak [break] Success: Seats available, proceed to seat selection):**  
     Якщо на запитаному маршруті є вільні місця, сервіс повертає мапу доступності (vailableSeats: [1..13, 15..36], price: 45000 коп), API віддає 200 OK, клієнт рендерить схему вагона з підсвіткою вільних місць. Спрацьовує reak: пасажир знайшов потрібний вагон, цикл огляду вагонів успішно завершується і процес переходить до вибору місця.
   * **Гілка повторної спроби (opt [continue] Retry: Carriage full, inspect another carriage):**  
     Якщо всі місця на запитаному інтервалі зайняті (isSoldOut: true), API повертає 200 OK з порожнім інвентарем, клієнт показує дружнє попередження: *"У цьому вагоні немає вільних місць. Будь ласка, оберіть інший вагон"*. Цикл огляду продовжується (continue), дозволяючи пасажиру обрати інший вагон для перевірки.

### 3.3. Діаграма послідовності (Sequence Diagram)
*(Файл артефакту: [diagrams/model_1.mmd](diagrams/model_1.mmd))*

`mermaid
---
config:
  theme: redux-color
---
sequenceDiagram
    %% autonumber
    actor P as Passenger
    participant UI as Web Client
    participant API as Fastify API Gateway
    participant Svc as Booking Service
    participant DB as PostgreSQL Database

    %% =============================================================
    %% UC-01..02: View Carriage and Available Seats (Lazy Evaluation)
    %% =============================================================
    loop Carriage Browsing and Seat Inspection
        P->>+UI: Select trip and carriage (tripId, carriageId, stations: [1..4])
        UI->>+API: Request seat map (tripId, carriageId, stations: [1..4])
        API->>+Svc: Get available seats layout (tripId, carriageId, fromOrder: 1, toOrder: 4)

        Svc->>+DB: Query physical seats and subtract occupied segments (ADR 002)
        DB-->>-Svc: Return physical seat template and occupied intervals

        rect rgb(235, 255, 235)
        break [break] Success: Seats available, proceed to seat selection
            Note over API, DB: Success: Available seats calculated dynamically (Lazy Evaluation - ADR 002)
            Svc-->>API: Return seat availability map (availableSeats: [1..13, 15..36], price: 45000 коп)
            API-->>UI: 200 OK (Interactive carriage schema with seat #14 free)
            UI-->>P: Render interactive seat layout (highlight seat #14 as free)
            Note over P, UI: [break] Suitable carriage found. Exit loop and proceed to hold reservation.
        end
        end

        rect rgb(255, 235, 235)
        opt [continue] Retry: Carriage full, inspect another carriage
            Note over API, DB: Failure: All seats reserved or purchased for interval [1..4)
            Svc-->>API: Return empty inventory status (availableSeats: [], isSoldOut: true)
            API-->>UI: 200 OK (Empty seat availability response)
            UI-->>P: Friendly alert: "No available seats in this carriage. Please pick another carriage."
            Note over P, UI: [continue] Loop iterates: Passenger selects another carriage to inspect
        end
        end
    end

    deactivate Svc
    deactivate API
    deactivate UI
`

### 3.4. Постумови (Postconditions)
* Клієнт відображає актуальний стан вільних місць з урахуванням діючих 10-хвилинних холдів інших клієнтів.

---

## 4. Сценарій 2: Бронювання місця (Холд на 10 хв) із циклом вибору (UC-05, UC-06, UC-07)

### 4.1. Опис та передумови (Preconditions)
* **Прецеденти:** UC-05: Бронювання місця (Холд 10 хв), UC-06: Перевірка перетину інтервалів, UC-07: Перевірка ліміту 1 активного холда.
* **Передумови:** Пасажир авторизований, переглядає інтерактивну карту вагона.
* **Суть сценарію:** Реалізація **ADR 001** (монотонний порядок зупинок), **ADR 006** (стан HELD), **ADR 007** (неблокуюче блокування рядків SKIP LOCKED) та **ADR 008** (ціна в копійках). Сценарій спроєктовано як продуктовий цикл (loop), у якому пасажир обирає місце і, у разі конфлікту гонки запитів, не викидається з форми, а оновлює мапу вагона і обирає інше крісло.

### 4.2. Покроковий перебіг взаємодії
1. **Продуктовий цикл вибору місця (loop Seat Selection and Hold Process):**
   * Пасажир обирає місце №14.
   * Web Client надсилає запит POST /api/v1/trips/{tripId}/holds із параметрами місця та інтервалу [1..4].
   * Booking Service відкриває транзакцію (BEGIN) і виконує атомарну перевірку кількості активних холдів користувача (count < 1).
2. **Фатальна гілка перевірки ліміту (reak [break] Stop: User already has an active hold (count >= 1)):**
   * Якщо у користувача вже є активний холд (count >= 1), транзакція скасовується (ROLLBACK), сервіс повертає 409 Conflict (Hold limit exceeded: max 1 active hold).
   * Клієнт показує попередження: *"У вас уже є активна бронь. Будь ласка, завершіть або скасуйте її"*.
   * Спрацьовує reak: цикл припиняється, пасажир має розібратися з попереднім холдом.
3. **Гілка відсутності перевищення ліміту (count == 0):**
   * Сервіс блокує місце №14 неблокуючим селектором з перевіркою перетину зупинок:  
     SELECT id FROM ticket_segment WHERE seat=14 AND status IN ('HELD','PAID') AND max(from, ) < min(to, ) FOR UPDATE SKIP LOCKED.
4. **Гілка повторної спроби при конфлікті (opt [continue] Retry: Seat already taken by another user (Race condition)):**
   * Якщо місце щойно зайняв інший клієнт (гонка запитів / Race condition), сервіс виконує ROLLBACK, API повертає 409 Conflict (Seat already reserved).
   * Клієнт автоматично запитує свіжу схему вагона (200 OK), показує ввічливе сповіщення: *"Вибачте, це місце щойно забронювали! Мапу оновлено, будь ласка, оберіть інше"*.
   * Через оператор continue цикл повторюється для вибору іншого доступного місця.
5. **Гілка успішного створення холду (reak [break] Success: Seat is held, exit loop):**
   * Якщо місце вільне на запитаному інтервалі, сервіс створює запис у БД:  
     INSERT INTO ticket_segment (status='HELD', ttl=600s, price=45000 коп, hold_expires_at=NOW()+10m).
   * База повертає згенерований 	icketId (UUIDv7) та час закінчення дії холда.
   * Транзакція фіксується (COMMIT), API повертає 201 Created (holdId: UUIDv7, countdown: 600s).
   * Клієнт запускає 10-хвилинний таймер зворотного відліку та відкриває форму введення даних пасажира.
   * Спрацьовує reak: успішний вихід із циклу та перехід до наступного сценарію.

### 4.3. Діаграма послідовності (Sequence Diagram)
*(Файл артефакту: [diagrams/model_2.mmd](diagrams/model_2.mmd))*

`mermaid
---
config:
  theme: redux-color
---
sequenceDiagram
    %% autonumber
    actor P as Passenger
    participant UI as Web Client
    participant API as Fastify API Gateway
    participant Svc as Booking Service
    participant DB as PostgreSQL Database

    %% =============================================================
    %% UC-05: Seat Hold Reservation (10 min TTL with Selection Loop)
    %% =============================================================
    loop Seat Selection and Hold Process
        P->>+UI: Select seat (seatNumber: 14)
        UI->>+API: Request hold for seat (tripId, carriageId, seat: 14, stations: [1..4])
        API->>+Svc: Reserve seat hold (userId, tripId, carriageId, seat: 14, from: 1, to: 4)

        Svc->>+DB: Begin database transaction (BEGIN)
        DB-->>-Svc: Transaction started (OK)

        Svc->>+DB: Check active holds count for user (userId, status: HELD)
        DB-->>-Svc: Return active count (count: 0)

        rect rgb(255, 235, 235)
        break [break] Stop: User already has an active hold (count >= 1)
            Svc->>+DB: Rollback transaction (ROLLBACK)
            DB-->>-Svc: Transaction cancelled (OK)
            Svc-->>API: Hold limit reached error (HoldLimitExceeded)
            API-->>UI: 409 Conflict (Hold limit exceeded: max 1 active hold)
            UI-->>P: Friendly alert: "You already have an active hold. Please complete or cancel it first."
            Note over P, DB: [break] Fatal limit reached. Terminate loop, passenger must clear prior hold.
        end
        end

        Note over API, DB: Active hold limit not exceeded (count == 0): proceed to seat reservation
        Svc->>+DB: Lock seat #14 and check station overlap (seat: 14, max(from) < min(to), SKIP LOCKED)
        DB-->>-Svc: Return conflict status (conflicts: 0)

        rect rgb(255, 235, 235)
        opt [continue] Retry: Seat already taken by another user (Race condition)
            Note over API, DB: Conflict: Seat was just reserved by someone else
            Svc->>+DB: Rollback transaction (ROLLBACK)
            DB-->>-Svc: Transaction cancelled (OK)
            Svc-->>API: Seat already taken error (SeatConflictError)
            API-->>UI: 409 Conflict (Seat already reserved)
            UI->>+API: Fetch updated available seats (tripId, carriageId, stations: [1..4])
            API-->>-UI: 200 OK (Updated seat map)
            UI-->>P: Friendly alert: "Sorry, this seat was just reserved! Map updated, please pick another."
            Note over P, UI: [continue] Loop iterates: Passenger selects another available seat
        end
        end

        rect rgb(235, 255, 235)
        break [break] Success: Seat is held, exit loop
            Svc->>+DB: Create hold record (tripId, seat: 14, status: HELD, ttl: 600s, price: 45000 коп)
            DB-->>-Svc: Return ticket ID and expiration time (ticketId: UUIDv7, expiresAt: NOW()+10m)
            Svc->>+DB: Commit transaction (COMMIT)
            DB-->>-Svc: Transaction committed (OK)

            Svc-->>API: Hold confirmed (ticketId: UUIDv7, countdown: 600s)
            API-->>UI: 201 Created (holdId: UUIDv7, countdown: 600s)
            UI-->>P: Start 10-minute countdown (10:00) and show passenger form
            Note over P, UI: [break] Successfully held! Loop terminates, proceed to passenger data entry.
        end
        end
    end

    deactivate Svc
    deactivate API
    deactivate UI
`

### 4.4. Постумови (Postconditions)
* У системі створено запис 	icket_segment у статусі HELD на 600 секунд. Інші пасажири бачать це місце як зайняте на запитаному інтервалі зупинок.

---
## 5. Сценарій 3: Введення даних пасажира, збереження попутника та чекаут (UC-10, 11, 12, 08)

### 5.1. Опис та передумови (Preconditions)
* **Прецеденти:** UC-10: Заповнення даних пасажира, UC-11: Автозбереження попутника, UC-12: Ініціація покупки, UC-08: Таймаут введення даних (>10 хв).
* **Передумови:** Пасажир має активний холд, заповнює анкетні дані.
* **Суть сценарію:** Оформлення квитка на конкретну особу з опційним автозбереженням профілю в адресну книгу користувача (opt), а також валідація залишкового часу життя холда (TTL) перед створенням платіжної сесії (з обробкою можливої недоступності платіжного шлюзу).

### 5.2. Покроковий перебіг взаємодії
1. Пасажир вводить ПІБ та серію/номер документа.
2. **Опціональний фрагмент opt [Save companion...] (UC-11):**  
   Якщо встановлено прапорець «Зберегти попутника», фронтенд викликає ендпоінт збереження. Дані вставляються в таблицю passengers, прив'язуючись до user_id. Сервер повертає 201 Created (Companion saved).
3. Пасажир натискає кнопку «Перейти до оплати» (UC-12).
4. Web Client надсилає запит на чекаут: POST /api/v1/tickets/{ticketId}/checkout.
5. Booking Service перевіряє в БД статус та актуальність холда:  
   SELECT status, hold_expires_at FROM ticket_segment WHERE id = .
6. **Комбінований фрагмент lt (Валідність холда):**
   * **Гілка валідного холда (TTL > 0):**  
     Сервіс звертається до зовнішнього шлюзу LiqPay: Create payment session (orderId=ticketId, amount=45000 коп, callbackUrl).
     * **Якщо шлюз відповів успішно:** LiqPay повертає paymentUrl та invoiceId, API віддає 200 OK, фронтенд перенаправляє пасажира на 3D-Secure.
     * **Якщо сервіс оплати недоступний (503 / Timeout):** API повертає **502 Bad Gateway**, але холд **не скасовується** (залишається HELD у межах жорсткого 10-хвилинного TTL), і пасажир може повторити спробу чекауту.
   * **Гілка прострочення (TTL <= 0 — UC-08):**  
     Якщо 10 хвилин вичерпано до натискання кнопки оплати, сервіс оновлює статус на EXPIRED і повертає **410 Gone (Reservation expired)**. Клієнт зупиняє таймер і пропонує обрати місце повторно.

### 5.3. Діаграма послідовності (Sequence Diagram)
*(Файл артефакту: [diagrams/model_3.mmd](diagrams/model_3.mmd))*

```mermaid
---
config:
  theme: redux-color
---
sequenceDiagram
    %% autonumber
    actor P as Passenger
    participant UI as Web Client
    participant API as Fastify API Gateway
    participant Svc as Booking Service
    participant DB as PostgreSQL Database
    participant Bank as LiqPay Payment Gateway

    %% =============================================================
    %% UC-08..10: Passenger Details and Checkout Session Initialization
    %% =============================================================
    P->>+UI: Enter passenger full name and document ID

    opt Save companion to passenger address book for future trips
        UI->>+API: POST /api/v1/passengers (userId, fullName: "Ivanenko I.", docId: "AB123456")
        API->>+DB: INSERT INTO passengers (user_id, full_name, doc_id)
        DB-->>-API: Passenger record created (passengerId: 104)
        API-->>-UI: 201 Created (Companion saved to user profile)
    end

    P->>UI: Click "Proceed to payment"
    UI->>+API: Request checkout session (ticketId: UUIDv7)
    API->>+Svc: Initiate checkout session (ticketId, userId)

    Svc->>+DB: Query ticket hold status and remaining TTL (ticket_segment)
    DB-->>-Svc: Return hold record (status: HELD, expiresAt: 10:10:00, remainingTTL: 420s)

    alt Seat hold is active and valid (TTL > 0)
        Note over API, Bank: Success: Seat hold valid (Initialize External Checkout Session)
        Svc->>+Bank: Create payment session (orderId: ticketId, amount: 45000 коп, callbackUrl)

        alt Payment gateway responds with checkout session
            rect rgb(235, 255, 235)
            Bank-->>Svc: Return payment checkout session (paymentUrl, invoiceId: "inv_123")
            Svc-->>API: Return checkout session DTO (paymentUrl, invoiceId)
            API-->>UI: 200 OK (paymentUrl: "https://pay.bank.ua/invoice/xyz")
            UI-->>P: Redirect to secure payment gateway page (LiqPay 3D-Secure)
            Note over P, Bank: Session initialized. Passenger redirected to 3D-Secure provider.
            end
        else Payment gateway unavailable (503 / Timeout)
            rect rgb(255, 235, 235)
            Bank-->>Svc: Error: Gateway unavailable or timeout (503 / ETIMEDOUT)
            Svc-->>API: Error: PaymentGatewayUnavailable
            API-->>UI: 502 Bad Gateway (Payment service temporarily unavailable)
            UI-->>P: Friendly alert: "Payment service is temporarily unavailable. Your seat is still held within the 10-min TTL - please try again."
            Note over P, Bank: Hold remains HELD within 10-min TTL, passenger can retry checkout.
            end
        end
        deactivate Bank
    else Seat hold has expired (TTL <= 0 or status != HELD)
        rect rgb(255, 235, 235)
            Note over API, DB: Failure: 10-minute hold window elapsed before checkout
            Svc->>+DB: Update ticket status to EXPIRED (ticketId, status: EXPIRED)
            DB-->>-Svc: Record updated (Seat released back to inventory)

            Svc-->>API: Error: HoldExpiredException
            API-->>UI: 410 Gone (Reservation expired)
            UI-->>P: Friendly alert: "Your 10-minute hold has expired. Please reselect your seat."
            Note over P, DB: Hold timed out. Inventory released, passenger redirected back to seat selection.
        end
    end

    deactivate Svc
    deactivate API
    deactivate UI
```

### 5.4. Постумови (Postconditions)
* Пасажир перенаправлений на сторінку банку (або отримав коректне повідомлення про тимчасову помилку сервісу оплат із збереженням холда в межах TTL), створено зовнішній інвойс із фіксацією суми платежу в копійках.

---

## 6. Сценарій 4: Обробка банківського вебхука, Snapshot та видача квитка (UC-13, 14, 15, 09)

### 6.1. Опис та передумови (Preconditions)
* **Прецеденти:** UC-13: Схвалення покупки, UC-14: Фіксація PAID та внесення Snapshot, UC-15: Генерація PDF-квитка, UC-09: Зняття холда -> EXPIRED.
* **Передумови:** Пасажир виконав введення карткових даних та підтвердив транзакцію 3D-Secure на шлюзі LiqPay.
* **Суть сценарію:** Реалізація **ADR 003 (Ticket Snapshot Pattern)**, жорсткого 10-хвилинного TTL (без продовження при помилці оплати) та паралельної обробки сповіщень.

### 6.2. Покроковий перебіг взаємодії
1. Пасажир підтверджує платіж у системі банку.
2. LiqPay асинхронно відправляє серверний вебхук POST /api/v1/payments/webhook із тілом invoiceId, status, amount, signature.
3. Fastify API Gateway приймає запит і передає його в Booking Service.
4. Booking Service перевіряє криптографічний підпис HMAC-SHA256 за допомогою спільного таємного ключа (secretKey).
5. **Комбінований фрагмент lt (Статус банківського платежу):**
   * **Гілка успіху (Payment status is SUCCESS — UC-13, 14, 15):**
     * Відкривається транзакція BEGIN, фіксується **Snapshot** (status = 'PAID', rozen_price, rozen_passenger_name), виконується COMMIT.
     * **Паралельний фрагмент par:**
       * **Потік 1:** Ticket Generator Worker генерує PDF із QR-кодом (UUIDv7).
       * **Потік 2:** Web Client отримує WebSocket-сповіщення TICKET_ISSUED і показує екран успіху.
     * API повертає банку 200 OK (status: accepted).
   * **Гілка неуспіху (Payment status is FAILURE — відхилено або помилка оплати, UC-09):**
     * Сервіс перевіряє в БД залишковий час жорсткого 10-хвилинного TTL (hold_expires_at).
     * **Якщо TTL > 0:** холд **залишається в статусі HELD** (додатковий час не додається). Пасажир отримує WebSocket PAYMENT_FAILED (retryAvailable: true) та може повторно оплатити в межах решти 10-хвилинного вікна.
     * **Якщо TTL <= 0 (або вебхук не прийшов до завершення TTL):** сервіс переводить квиток у **EXPIRED** (місце повертається в інвентар), а пасажиру летить WebSocket PAYMENT_FAILED (expired: true).
     * API підтверджує отримання вебхука кодом 200 OK (status: acknowledged).

### 6.3. Діаграма послідовності (Sequence Diagram)
*(Файл артефакту: [diagrams/model_4.mmd](diagrams/model_4.mmd))*

```mermaid
---
config:
  theme: redux-color
---
sequenceDiagram
    %% autonumber
    actor P as Passenger
    participant UI as Web Client
    participant API as Fastify API Gateway
    participant Svc as Booking Service
    participant DB as PostgreSQL Database
    participant Bank as LiqPay Payment Gateway
    participant PDF as Ticket Generator Worker

    %% =============================================================
    %% UC-13..15: Payment Webhook, Snapshot and Ticket Issuance
    %% =============================================================
    P->>Bank: Submit card details and confirm 3D-Secure
    activate Bank

    Bank->>+API: POST /api/v1/payments/webhook (invoiceId, status, amount: 45000 коп, signature: HMAC-SHA256)
    API->>+Svc: Process payment webhook (payload, signature)

    Svc->>Svc: Verify cryptographic HMAC-SHA256 signature (secretKey)

    alt Payment status is SUCCESS (Transaction approved)
        rect rgb(235, 255, 235)
        Note over API, DB: Success: Payment confirmed by bank (Freeze Snapshot & Issue Ticket)
        Svc->>+DB: Begin database transaction (BEGIN)
        DB-->>-Svc: Transaction started (OK)

        Svc->>+DB: Freeze ticket snapshot and update status (ticketId, status: PAID, price: 45000 коп, passenger: Ivanenko I.)
        DB-->>-Svc: Update successful (1 row affected, Snapshot frozen)

        Svc->>+DB: Commit transaction (COMMIT)
        DB-->>-Svc: Transaction committed (OK)

        par Parallel: PDF ticket generation and passenger live notification
            Svc->>+PDF: Render electronic ticket with QR (ticketId, qrPayload: UUIDv7)
            PDF-->>-Svc: Return PDF storage URL (pdfUrl: "/tickets/2026/uuid.pdf")
        and
            Svc->>+UI: Push WebSocket notification (event: TICKET_ISSUED, ticketId: UUIDv7)
            UI-->>-P: Render success screen (display QR code, download PDF button)
        end

        Svc-->>API: Payment processed acknowledgment (status: PROCESSED)
        API-->>Bank: 200 OK (status: accepted)
        end
    else Payment status is FAILURE (Card declined or bank error)
        rect rgb(255, 235, 235)
        Note over API, DB: Failure: Payment declined by bank — check remaining strict 10-min TTL
        Svc->>+DB: Check hold_expires_at for ticketId (ticket_segment)
        DB-->>-Svc: Return status and remainingTTL

        alt Hold TTL is still active (TTL > 0)
            Svc->>+UI: Push WebSocket notification (event: PAYMENT_FAILED, retryAvailable: true)
            UI-->>-P: Friendly alert: "Payment failed. Your seat is still held within the 10-min TTL — you can retry payment."
            Note over P, DB: Hold stays HELD within strict 10-min TTL (no extra time added)
        else Hold TTL has expired (TTL <= 0 or no webhook received before timeout)
            Svc->>+DB: Update ticket status to EXPIRED (ticketId, status: EXPIRED, releasedAt: NOW())
            DB-->>-Svc: Update successful (Seat released back to inventory)

            Svc->>+UI: Push WebSocket notification (event: PAYMENT_FAILED, expired: true)
            UI-->>-P: Friendly alert: "Payment failed and 10-min hold expired. Please reselect your seat."
        end

        Svc-->>API: Payment failure acknowledgment (status: FAILED)
        API-->>Bank: 200 OK (status: acknowledged)
        end
    end

    deactivate Svc
    deactivate API
    deactivate Bank
```

### 6.4. Постумови (Postconditions)
* Зафіксовано юридичний та фінансовий документ: квиток набув незмінного статусу PAID із PDF/QR, або залишився HELD для повторної оплати в межах TTL 10 хв, або перейшов у EXPIRED після вичерпання TTL.

---
## 7. Аудит узгодженості та відповідності архітектурі

### 7.1. Звірка з ER-моделлю та схемою бази даних (Завдання 1)
Усі повідомлення, операції та атрибути у діаграмах послідовності суворо відповідають реляційній моделі даних:
1. `ticket_segment`: безпосередньо використовується в усіх 4 сценаріях; підтримує переходи станів `HELD -> PAID` / `HELD -> EXPIRED` (ADR 006) та містить обов'язкові Snapshot-поля (`frozen_price`, `frozen_passenger_name`, `pdf_url`) згідно з ADR 003.
2. `seat_templates` та `carriages`: задіяні у Сценарії 1 для розрахунку схеми вагона на льоту (ADR 002).
3. `passengers`: підтримує збереження профілів попутників у Сценарії 3 з прив'язкою до `user_id`.
4. `trips` та `stops`: визначають монотонний числовий порядок зупинок (`[1..4]`) для інтервальної перевірки безконфліктності $\max(from_1, from_2) < \min(to_1, to_2)$ (ADR 001).

### 7.2. Звірка кроків діаграм зі сценаріями Gherkin (Завдання 2)
Динамічні кроки діаграм повністю покривають BDD-сценарії із `docs/lab2/spec.md`:
* **Gherkin Scenario: "Successful seat hold reservation":** відповідає зеленій гілці Сценарію 2 (вставка запису `HELD`, генерація `UUIDv7`, таймер 600 с).
* **Gherkin Scenario: "Seat hold rejection due to interval conflict":** відповідає підгілці `opt [continue]` Сценарію 2 (повернення коду 409, автоматичне оновлення схеми та повторна спроба).
* **Gherkin Scenario: "Rejection due to active hold limit":** відповідає підгілці `break` Сценарію 2 (виявлення `count >= 1`, відкат транзакції та зупинка процесу).
* **Gherkin Scenario: "Auto-save new companion to user profile":** відповідає блоку `opt` Сценарію 3 (вставка в `passengers`).
* **Gherkin Scenario: "Checkout initiation with hold expiration":** відповідає червоній гілці Сценарію 3 (повернення `410 Gone`).
* **Gherkin Scenario: "Successful ticket payment and snapshot generation":** відповідає гілці `alt SUCCESS` + `par` Сценарію 4.

### 7.3. Аудит коректності Activation Bars та Lifelines
* **Неперервність активності:** Жодна смуга активності не обривається всередині умовних блоків `alt` або `opt`. Учасники `Fastify API Gateway` та `Booking Service` активуються на початку зовнішнього HTTP-виклику і коректно завершують роботу (`deactivate`) лише після відправки фінальної відповіді клієнту або шлюзу.
* **Атомарність викликів до БД:** База даних `PostgreSQL Database` активується суто на час виконання SQL-запитів через стрілочні суфікси `+DB` та `-DB`, що унеможливлює зависання стеку в парсерах Mermaid.

### 7.4. Топ-3 архітектурні розбіжності (динаміка взаємодії ↔ статична модель)

1. **Розбіжність 1 (Асинхронний життєвий цикл оплати vs Синхронний REST):**  
   *Суть розбіжності:* У початковому концептуальному описі виклик банку розглядався як синхронний HTTP-запит «клієнт відправив гроші $\to$ сервер одразу відповів квитком».  
   *Узгодження:* У Сценарії 3 та 4 зафіксовано реалістичну асинхронну модель: клієнт лише перенаправляється на еквайринг (`Redirect URL`), а підтвердження оплати надходить окремим серверним вебхуком (`POST /webhook`) від LiqPay з перевіркою підпису HMAC. Для негайного оновлення UI клієнта введено WebSocket-канал. Рішення офіційно закріплено в новому **ADR 014** (`docs/lab1/adr/014-asynchronous-payment-webhook-processing.md`).

2. **Розбіжність 2 (Семантика таймауту холда: 410 Gone vs 404 Not Found):**  
   *Суть розбіжності:* У специфікації Завдання 2 статус-код при спробі чекауту простроченого холда не був деталізований (повертався загальний 400 Bad Request або 404).  
   *Узгодження:* У Сценарії 3 формалізовано канонічний код **`410 Gone`**. На відміну від 404 (ресурс ніколи не існував), 410 чітко сигналізує клієнту, що тимчасовий ресурс холда існував, але його TTL (10 хвилин) вичерпано і він знищений назавжди, що дозволяє фронтенду коректно скинути таймер і запропонувати повторний вибір.

3. **Розбіжність 3 (Паралельна видача квитка замість блокуючого рендерингу PDF):**  
   *Суть розбіжності:* Генерація PDF-файлу з рендерингом векторного QR-коду займає від 300 до 800 мс процесорного часу. Синхронна генерація PDF всередині обробника вебхука блокувала б відповідь платіжному шлюзу та призводила до повторних retry-запитів від банку.  
   *Узгодження:* У Сценарії 4 введено комбінований фрагмент **`par`**: платіжна транзакція фіксується атомарно в БД за <10 мс, банку повертається `200 OK`, а генерація PDF та WebSocket-пуш виконуються паралельно у фоновому воркері.
