import { eq } from 'drizzle-orm';
import type { FastifyInstance } from 'fastify';
import type { Pool } from 'pg';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { setupTestDb, truncateAllTables } from '../../../../test/helpers/db.js';
import { buildApp } from '../../../app.js';
import { passengers, users } from '../../../db/schema.js';
import {
	adminId,
	otherId,
	ownerId,
	passenger,
	seedTicket,
	seedUsers,
} from './fixtures/passengers.fixtures.js';

const url = '/api/passengers';
const headers = { 'x-test-user-id': ownerId };
const deleteUrl = `${url}/${passenger.passengerId}`;
const saved = { ...passenger, userId: ownerId };

describe('passengers (Integration)', () => {
	let pool: Pool;
	let app: FastifyInstance;

	beforeAll(async () => {
		pool = await setupTestDb();
		app = await buildApp({ pool, logger: false });

		// Лише для тестів, поки в проєкті немає спільного authContext.
		app.addHook('onRequest', async request => {
			const id = request.headers['x-test-user-id'];
			if (typeof id !== 'string') return;

			const [user] = await app.db
				.select({ userId: users.userId, role: users.userRole })
				.from(users)
				.where(eq(users.userId, id));

			if (user) Object.assign(request, { user });
		});

		await app.ready();
	});

	beforeEach(async () => {
		await truncateAllTables(pool);
		await seedUsers(app.db);
	});

	afterAll(async () => {
		await app?.close();
		await pool?.end();
	});

	describe('GET /api/passengers', () => {
		it('200: повертає лише своїх попутників без поля userId', async () => {
			await app.db.insert(passengers).values([
				saved,
				{ userId: otherId, passengerName: 'Іван', passengerLastname: 'Коваль' },
			]);

			const res = await app.inject({ method: 'GET', url, headers });

			expect(res.statusCode).toBe(200);
			expect(res.json()).toEqual({ items: [passenger] });
		});

		it('200: застосовує limit та offset після сортування', async () => {
			await app.db.insert(passengers).values([
				saved,
				{ userId: ownerId, passengerName: 'Іван', passengerLastname: 'Бондар' },
				{ userId: ownerId, passengerName: 'Іван', passengerLastname: 'Яремчук' },
			]);

			const res = await app.inject({ method: 'GET', url: `${url}?limit=1&offset=1`, headers });

			expect(res.statusCode).toBe(200);
			expect(res.json()).toEqual({ items: [passenger] });
		});

		it('400: відхиляє limit понад 100', async () => {
			const res = await app.inject({ method: 'GET', url: `${url}?limit=101`, headers });
			expect(res.statusCode).toBe(400);
		});

		it('401: користувач не авторизований', async () => {
			const res = await app.inject({ method: 'GET', url });
			expect(res.statusCode).toBe(401);
			expect(res.json()).toMatchObject({ code: 'UNAUTHORIZED' });
		});

		it('403: адміністратор не має ролі PASSENGER', async () => {
			const res = await app.inject({
				method: 'GET',
                url,
				headers: { 'x-test-user-id': adminId },
			});
			expect(res.statusCode).toBe(403);
			expect(res.json()).toMatchObject({ code: 'FORBIDDEN' });
		});
	});

	describe('POST /api/passengers', () => {
		it('201: зберігає попутника за ID власника з контексту', async () => {
			const payload = {
				passengerName: ' Олена ',
				passengerLastname: ' Шевченко ',
				userId: otherId,
			};
			const res = await app.inject({ method: 'POST', url, headers, payload });

			expect(res.statusCode).toBe(201);
			const rows = await app.db.select().from(passengers);
			expect(rows).toHaveLength(1);
			const [row] = rows;
			expect(row).toMatchObject({
				userId: ownerId,
				passengerName: 'Олена',
				passengerLastname: 'Шевченко',
			});
			expect(res.json()).toEqual({ ...passenger, passengerId: row?.passengerId });
		});

		it('400: не зберігає порожнє ім’я', async () => {
			const payload = { passengerName: '  ', passengerLastname: 'Коваль' };
			const res = await app.inject({ method: 'POST', url, headers, payload });
			expect(res.statusCode).toBe(400);
			expect(await app.db.select().from(passengers)).toHaveLength(0);
		});
	});

	describe('DELETE /api/passengers/:passengerId', () => {
		it('204: видаляє свого попутника і повертає порожнє тіло', async () => {
			await app.db.insert(passengers).values(saved);
			const res = await app.inject({ method: 'DELETE', url: deleteUrl, headers });

			expect(res.statusCode).toBe(204);
			expect(res.body).toBe('');
			expect(await app.db.select().from(passengers)).toHaveLength(0);
		});

		it('400: відхиляє невалідний UUID', async () => {
			const res = await app.inject({ method: 'DELETE', url: `${url}/bad-id`, headers });
			expect(res.statusCode).toBe(400);
		});

		it('404: не знаходить відсутнього попутника', async () => {
			const res = await app.inject({ method: 'DELETE', url: deleteUrl, headers });
			expect(res.statusCode).toBe(404);
			expect(res.json()).toMatchObject({ code: 'NOT_FOUND' });
		});

		it('404: залишає чужого попутника в БД', async () => {
			const foreign = { ...passenger, userId: otherId };
			await app.db.insert(passengers).values(foreign);
			const res = await app.inject({ method: 'DELETE', url: deleteUrl, headers });

			expect(res.statusCode).toBe(404);
			expect(res.json()).toMatchObject({ code: 'NOT_FOUND' });
			expect(await app.db.select().from(passengers)).toEqual([foreign]);
		});

		it('409: не видаляє попутника, для якого є квиток', async () => {
			await app.db.insert(passengers).values(saved);
			await seedTicket(app.db);
			const res = await app.inject({ method: 'DELETE', url: deleteUrl, headers });

			expect(res.statusCode).toBe(409);
			expect(res.json()).toMatchObject({ code: 'CONFLICT' });
			expect(await app.db.select().from(passengers)).toEqual([saved]);
		});
	});
});