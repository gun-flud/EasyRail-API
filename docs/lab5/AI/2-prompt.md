# Промпт 2. Специфікація архітектури (Лаба 5)

Я хочу підготувати spec.md для Завдання 5 (Компонентна архітектура)



1. Межі системи:
   - EasyRail Core System — це основа, суцільна межа (UI, Fastify Gateway, Inventory, Booking & Hold, Passenger, Ticket Worker, Drizzle ORM, PostgreSQL 16).
   - Зовнішні системи: LiqPay, OAuth2/IdP, SMTP/Email.

2. Інтерфейси та порти:
   - На межі Core: pwh (webhook in), pPsp (PSP out), pMail (email out).
   - Між Core та Auth: pAuth (gRPC).
   - На межі Auth: pOidc.
   - Provided/Required: IRestAPI, IWebSocketPush, IInventoryService, IBookingService, IPassengerService, IDataAccess, IPdfGenerator, IAuth.




Покажи короткий план, що саме буде в spec.md
Після цього згенеруй файл spec.md, обов'язково додавши розділ з аудитом (трасування компонентів до вимог EARS, UC та ERD) та топ-3 розбіжності з попередніми лабораторними.

Поки що нічого не генеруй, чекаю на план.