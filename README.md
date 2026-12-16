# EasyRail API

**EasyRail** - це спеціалізований бекенд-сервіс для пасажирських залізничних перевезень. 
Головна ідея - **інтервальне бронювання**: одне місце у вагоні можна продати різним пасажирам на послідовних ділянках маршруту (наприклад, *Київ → Вінниця* та *Вінниця → Львів*) без накладок і подвійних бронювань.

**Інженерна мета:** Практичне дослідження та побудова відмовостійкої, конкурентної системи з транзакційною ізоляцією, розрахунком колізій на відрізках у реальному часі та незмінними фінансовими зліпками (Snapshot Pattern).

**Стек:**
* **Runtime & Мова:** Node.js 22 LTS, TypeScript 5.x (`NodeNext`, `verbatimModuleSyntax`, `noUncheckedIndexedAccess`).
* **Веб-сервер:** Fastify v5 (висока пропускна здатність, модульна архітектура).
* **Контракти та валідація:** Zod + `fastify-type-provider-zod` (Single Source of Truth).
* **База даних:** PostgreSQL 18 (Alpine) + Drizzle ORM (транзакції, `SELECT ... FOR UPDATE`, часткові індекси).
* **Тестування:** Vitest (інтеграційне тестування через `app.inject()` без підняття відкритих портів).
* **Документація:** OpenAPI 3.0 / Swagger UI (`/docs`).
* **DevOps:** Docker Multi-Stage Build, Docker Compose, pnpm v9.

---

## Швидкий запуск (після форку)

### 1. Зробіть форк репозиторію на GitHub
1. Відкрийте основний репозиторій: `https://github.com/gun-flud/EasyRail-API` та натисніть **Fork**.
2. Якщо потрібні всі гілки розробки, а не лише `main`, зніміть галочку **Copy the `main` branch only**.
3. Натисніть **Create fork** - копія проєкту з'явиться у вашому профілі GitHub.

### 2. Клонуйте репозиторій та встановіть залежності
```bash
git clone [https://github.com/](https://github.com/)<ваш-нік>/EasyRail-API.git
cd EasyRail-API
pnpm --dir backend install
```

### 3. Налаштуйте змінні оточення (`.env`)
Скопіюйте файли-шаблони та заповніть свої значення:
```bash
cp .env.example .env
cp backend/.env.example backend/.env
```
* У кореневому **`.env`** вкажіть `DB_USER`, `DB_PASSWORD`, `DB_NAME` та `BACKEND_PORT` (за замовчуванням `8080`).
* У **`backend/.env`** пропишіть `DATABASE_URL` з тими самими даними БД та задайте власний `JWT_SECRET`.

### 4. Запустіть контейнери в Docker
```bash
docker compose up --build -d
```

### 5. Проженіть міграції та заповніть базу тестовими даними (сід)
```bash
pnpm --dir backend db:migrate
pnpm --dir backend db:seed:small   # або db:seed:large
```

### 6. Локальний запуск сервера (опційно)
Після кроку 3 сервер уже працює в Docker на `http://localhost:8080`. Якщо хочете запускати сервер локально:
```bash
docker compose stop backend
pnpm --dir backend dev
```

---

## Корисні адреси та команди

* **API:** `http://localhost:8080`
* **Swagger UI (інтерактивна документація та тест запитів):** `http://localhost:8080/docs`
* **pgAdmin (вебінтерфейс БД):** `http://localhost:5050`
* **Перевірка типів, лінтера та тестів:**
  ```bash
  pnpm --dir backend typecheck
  pnpm --dir backend lint
  pnpm --dir backend test
  ```
* **Архітектура та специфікація:** [`docs/spec.md`](./docs/spec.md), [`docs/DEFENSE.md`](./docs/DEFENSE.md)