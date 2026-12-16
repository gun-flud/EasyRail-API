import type { FastifyInstance } from 'fastify';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { Pool } from 'pg';

import { buildApp } from '../../../app.js';
import { setupTestDb, truncateAllTables } from '../../../../test/helpers/db.js';
import {
	carriages,
	carriageTypeList,
	orders,
	passengers,
	routes,
	seatTemplatesList,
	stations,
	stops,
	ticketSegment,
	trips,
	users,
} from '../../../db/schema.js';

const ID = {
	kyiv: '0193a5b0-0000-7000-8000-000000000001',
	vinnytsia: '0193a5b0-0000-7000-8000-000000000002',
	lviv: '0193a5b0-0000-7000-8000-000000000003',
	route: '0193a5b0-0000-7000-8000-000000000010',
	stopKyiv: '0193a5b0-0000-7000-8000-000000000011',
	stopVinnytsia: '0193a5b0-0000-7000-8000-000000000012',
	trip: '0193a5b0-0000-7000-8000-000000000020',
	coupeType: '0193a5b0-0000-7000-8000-000000000030',
	carriage: '0193a5b0-0000-7000-8000-000000000040',
	seat1: '0193a5b0-0000-7000-8000-000000000051',
	seat2: '0193a5b0-0000-7000-8000-000000000052',
	order: '0193a5b0-0000-7000-8000-000000000060',
	user: '0193a5b0-0000-7000-8000-000000000070',
	passenger: '0193a5b0-0000-7000-8000-000000000080',
};

describe('trips (Integration)', () => {
	let pool: Pool;
	let app: FastifyInstance;

	beforeAll(async () => {
		pool = await setupTestDb();
		app = await buildApp({ pool, logger: false });
		await app.ready();
	});

	beforeEach(async () => {
		await truncateAllTables(pool);
	});

	afterAll(async () => {
		await app?.close();
		await pool?.end();
	});

	// Базовий маршрут: Київ (1) - Вінниця (2, стоянка 10 хв) - Львів (3), 1 купейний вагон на 2 місця
	async function seedTrip() {
		await app.db.insert(stations).values([
			{ stationId: ID.kyiv, stationName: 'Київ', city: 'Київ' },
			{ stationId: ID.vinnytsia, stationName: 'Вінниця', city: 'Вінниця' },
			{ stationId: ID.lviv, stationName: 'Львів', city: 'Львів' },
		]);

		await app.db.insert(routes).values({
			routeId: ID.route,
			routeNumber: '043К',
			routeName: 'Київ — Львів',
			trainType: 'FAST',
			baseSegmentPrice: 10000,
			routeStatus: 'ACTIVE',
		});

		await app.db.insert(stops).values([
			{
				stopId: ID.stopKyiv,
				routeId: ID.route,
				stationId: ID.kyiv,
				stopOrder: 1,
				arrivalOffsetMinutes: 0,
				departureOffsetMinutes: 0,
			},
			{
				stopId: ID.stopVinnytsia,
				routeId: ID.route,
				stationId: ID.vinnytsia,
				stopOrder: 2,
				arrivalOffsetMinutes: 60,
				departureOffsetMinutes: 70,
			},
			{
				routeId: ID.route,
				stationId: ID.lviv,
				stopOrder: 3,
				arrivalOffsetMinutes: 180,
				departureOffsetMinutes: 180,
			},
		]);

		await app.db.insert(trips).values({
			tripId: ID.trip,
			routeId: ID.route,
			departureTime: '2026-12-20T10:00:00.000Z',
			delayMinutes: 0,
			tripStatus: 'SCHEDULED',
		});

		await app.db.insert(carriageTypeList).values({
			carriageTypeId: ID.coupeType,
			carriageType: 'COUPE',
			carriageTypePriceMultiplier: 150,
		});

		await app.db.insert(carriages).values({
			carriageId: ID.carriage,
			routeId: ID.route,
			carriageNumber: 1,
			carriageTypeId: ID.coupeType,
		});

		await app.db.insert(seatTemplatesList).values([
			{ seatId: ID.seat1, carriageTypeId: ID.coupeType, seatNumber: 1, tierType: 'DOWN', isSide: false },
			{ seatId: ID.seat2, carriageTypeId: ID.coupeType, seatNumber: 2, tierType: 'TOP', isSide: false },
		]);
	}

	describe('GET /api/trips/search', () => {
		it('200: знаходить рейс на відрізку та рахує ціну і тривалість', async () => {
			// Arrange
			await seedTrip();

			// Act
			const res = await app.inject({
				method: 'GET',
				url: '/api/trips/search',
				query: { fromStationId: ID.kyiv, toStationId: ID.lviv, date: '2026-12-20' },
			});

			// Assert
			expect(res.statusCode).toBe(200);
			expect(res.json()).toEqual([
				expect.objectContaining({
					tripId: ID.trip,
					routeNumber: '043К',
					durationMinutes: 180,
					priceForSegment: 30000, // 10000 * 150 * 2 / 100
				}),
			]);
		});

		it('400: відхиляє запит з однаковими станціями або невалідним UUID', async () => {
			const res = await app.inject({
				method: 'GET',
				url: '/api/trips/search',
				query: { fromStationId: ID.kyiv, toStationId: ID.kyiv, date: '2026-12-20' },
			});

			expect(res.statusCode).toBe(400);
		});
	});

	describe('GET /api/trips/:tripId/schedule', () => {
		it('200: повертає розклад зупинок із тривалістю стоянки', async () => {
			// Arrange
			await seedTrip();

			// Act
			const res = await app.inject({
				method: 'GET',
				url: `/api/trips/${ID.trip}/schedule`,
			});

			// Assert
			expect(res.statusCode).toBe(200);
			const schedule = res.json();
			expect(schedule.map((s: { stationName: string }) => s.stationName)).toEqual([
				'Київ',
				'Вінниця',
				'Львів',
			]);
			expect(schedule[1].stopDurationMinutes).toBe(10);
		});

		it('404: повертає помилку для неіснуючого рейсу', async () => {
			const res = await app.inject({
				method: 'GET',
				url: `/api/trips/${ID.trip}/schedule`,
			});

			expect(res.statusCode).toBe(404);
		});
	});

	describe('GET /api/trips/:tripId/seats', () => {
		it('200: враховує перетин відрізків при бронюванні (Київ - Вінниця не блокує Вінниця - Львів)', async () => {
			// Arrange: купуємо місце №1 тільки на відрізок Київ (1) -> Вінниця (2)
			await seedTrip();
			await app.db.insert(users).values({
				userId: ID.user,
				userName: 'test_user',
				hashedPassword: 'hashed_password_stub',
				email: 'test@easyrail.ua',
			});
			await app.db.insert(passengers).values({
				passengerId: ID.passenger,
				userId: ID.user,
				passengerLastname: 'Шевченко',
				passengerName: 'Тарас',
			});
			await app.db.insert(orders).values({
				orderId: ID.order,
				userId: ID.user,
				paidAt: new Date().toISOString(),
			});
			await app.db.insert(ticketSegment).values({
				orderId: ID.order,
				passengerId: ID.passenger,
				tripId: ID.trip,
				carriageId: ID.carriage,
				seatId: ID.seat1,
				fromStopId: ID.stopKyiv,
				toStopId: ID.stopVinnytsia,
				fromStopOrder: 1,
				toStopOrder: 2,
				ticketStatus: 'PAID',
				price: 15000,
			});

			// Act суміжний відрізок Вінниця - Львів (місце 1 вільне)
			const adjacentRes = await app.inject({
				method: 'GET',
				url: `/api/trips/${ID.trip}/seats`,
				query: { fromStationId: ID.vinnytsia, toStationId: ID.lviv },
			});

			// Act пересічний відрізок Київ Львів (місце 1 зайняте)
			const overlapRes = await app.inject({
				method: 'GET',
				url: `/api/trips/${ID.trip}/seats`,
				query: { fromStationId: ID.kyiv, toStationId: ID.lviv },
			});

			// Assert
			expect(adjacentRes.statusCode).toBe(200);
			expect(adjacentRes.json()[0]).toMatchObject({ seatNumber: 1, isAvailable: true });

			expect(overlapRes.statusCode).toBe(200);
			expect(overlapRes.json()[0]).toMatchObject({ seatNumber: 1, isAvailable: false });
		});

		it('400: повертає помилку при зворотному напрямку поїздки (Львів - Київ)', async () => {
			// Arrange
			await seedTrip();

			// Act
			const res = await app.inject({
				method: 'GET',
				url: `/api/trips/${ID.trip}/seats`,
				query: { fromStationId: ID.lviv, toStationId: ID.kyiv },
			});

			// Assert
			expect(res.statusCode).toBe(400);
		});
	});
});