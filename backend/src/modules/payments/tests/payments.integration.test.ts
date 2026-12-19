import type { FastifyInstance } from 'fastify';
import { Pool } from 'pg';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { buildApp } from '../../../app.js';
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
	ticketSnapshot,
	trips,
	users,
} from '../../../db/schema.js';
import { setupTestDb, truncateAllTables } from '../../../../test/helpers/db.js';
import type { WebhookBodyInput } from '../schemas/payments.schemas.js';
import { buildWebhookSignaturePayload, signWebhookPayload } from '../services/payments.service.js';

const WEBHOOK_SECRET = 'payments_integration_secret';
const ID = {
	user: '0195a1b2-0000-7000-8000-000000000001',
	passenger: '0195a1b2-0000-7000-8000-000000000002',
	order: '0195a1b2-0000-7000-8000-000000000003',
	ticket: '0195a1b2-0000-7000-8000-000000000004',
	route: '0195a1b2-0000-7000-8000-000000000005',
	trip: '0195a1b2-0000-7000-8000-000000000006',
	fromStation: '0195a1b2-0000-7000-8000-000000000007',
	toStation: '0195a1b2-0000-7000-8000-000000000008',
	fromStop: '0195a1b2-0000-7000-8000-000000000009',
	toStop: '0195a1b2-0000-7000-8000-000000000010',
	carriageType: '0195a1b2-0000-7000-8000-000000000011',
	carriage: '0195a1b2-0000-7000-8000-000000000012',
	seat: '0195a1b2-0000-7000-8000-000000000013',
} as const;

describe('payments (Integration)', () => {
	let pool: Pool;
	let app: FastifyInstance;
	let previousWebhookSecret: string | undefined;

	beforeAll(async () => {
		previousWebhookSecret = process.env.PAYMENT_WEBHOOK_SECRET;
		process.env.PAYMENT_WEBHOOK_SECRET = WEBHOOK_SECRET;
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
		if (previousWebhookSecret === undefined) {
			delete process.env.PAYMENT_WEBHOOK_SECRET;
		} else {
			process.env.PAYMENT_WEBHOOK_SECRET = previousWebhookSecret;
		}
	});

	async function seedHeldTicket() {
		await app.db.insert(users).values({
			userId: ID.user,
			userName: 'payer',
			hashedPassword: 'hash',
			email: 'payer@example.com',
		});

		await app.db.insert(passengers).values({
			passengerId: ID.passenger,
			userId: ID.user,
			passengerLastname: 'Smith',
			passengerName: 'John',
		});

		await app.db.insert(routes).values({
			routeId: ID.route,
			routeNumber: '101K',
			routeName: 'Kyiv - Lviv',
			baseSegmentPrice: 45000,
			routeStatus: 'ACTIVE',
		});

		await app.db.insert(stations).values([
			{ stationId: ID.fromStation, stationName: 'Kyiv', city: 'Kyiv' },
			{ stationId: ID.toStation, stationName: 'Lviv', city: 'Lviv' },
		]);

		await app.db.insert(stops).values([
			{
				stopId: ID.fromStop,
				routeId: ID.route,
				stationId: ID.fromStation,
				stopOrder: 1,
				arrivalOffsetMinutes: 0,
				departureOffsetMinutes: 0,
			},
			{
				stopId: ID.toStop,
				routeId: ID.route,
				stationId: ID.toStation,
				stopOrder: 2,
				arrivalOffsetMinutes: 60,
				departureOffsetMinutes: 60,
			},
		]);

		await app.db.insert(trips).values({
			tripId: ID.trip,
			routeId: ID.route,
			departureTime: new Date(Date.now() + 24 * 60 * 60_000).toISOString(),
			delayMinutes: 0,
		});

		await app.db.insert(carriageTypeList).values({
			carriageTypeId: ID.carriageType,
			carriageType: 'COUPE',
			carriageTypePriceMultiplier: 100,
		});

		await app.db.insert(carriages).values({
			carriageId: ID.carriage,
			routeId: ID.route,
			carriageTypeId: ID.carriageType,
			carriageNumber: 1,
		});

		await app.db.insert(seatTemplatesList).values({
			seatId: ID.seat,
			carriageTypeId: ID.carriageType,
			seatNumber: 1,
			isSide: false,
			tierType: 'DOWN',
		});

		await app.db.insert(orders).values({
			orderId: ID.order,
			userId: ID.user,
			holdExpiresAt: new Date(Date.now() + 10 * 60_000).toISOString(),
		});

		await app.db.insert(ticketSegment).values({
			ticketId: ID.ticket,
			orderId: ID.order,
			passengerId: ID.passenger,
			tripId: ID.trip,
			carriageId: ID.carriage,
			seatId: ID.seat,
			fromStopId: ID.fromStop,
			toStopId: ID.toStop,
			fromStopOrder: 1,
			toStopOrder: 2,
			ticketStatus: 'HELD',
			price: 45000,
		});
	}

	it('POST /api/payments/webhook processes a valid payment and freezes the ticket snapshot', async () => {
		await seedHeldTicket();
		const body: WebhookBodyInput = {
			ticketId: ID.ticket,
			transactionId: 'tx_integration_1',
			status: 'SUCCESS',
			amount: 45000,
		};
		const signature = signWebhookPayload(buildWebhookSignaturePayload(body), WEBHOOK_SECRET);

		const response = await app.inject({
			method: 'POST',
			url: '/api/payments/webhook',
			headers: { 'x-signature': signature },
			payload: body,
		});

		expect(response.statusCode).toBe(200);
		expect(response.json()).toEqual({ ticketId: ID.ticket, status: 'PROCESSED' });

		const [ticket] = await app.db
			.select({ ticketStatus: ticketSegment.ticketStatus })
			.from(ticketSegment);
		const [order] = await app.db
			.select({ paymentTransactionId: orders.paymentTransactionId })
			.from(orders);
		const [snapshot] = await app.db
			.select({ ticketId: ticketSnapshot.ticketId })
			.from(ticketSnapshot);

		expect(ticket?.ticketStatus).toBe('PAID');
		expect(order?.paymentTransactionId).toBe('tx_integration_1');
		expect(snapshot?.ticketId).toBe(ID.ticket);
	});
});
