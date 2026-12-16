import type { FastifyInstance } from 'fastify';
import { Pool } from 'pg';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { buildApp } from '../../../app.js';
import { setupTestDb, truncateAllTables } from '../../../../test/helpers/db.js';
import { TEST_IDS } from './fixtures/refunds.fixtures.js';

describe('refunds (Integration)', () => {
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

	describe('POST /api/tickets/:ticketId/refund', () => {
		it('400: відхиляє невалідний UUID квитка', async () => {
			const res = await app.inject({
				method: 'POST',
				url: '/api/tickets/not-a-uuid/refund',
				payload: {},
			});

			expect(res.statusCode).toBe(400);
		});

		it('401: відхиляє запит для неавторизованого користувача', async () => {
			const res = await app.inject({
				method: 'POST',
				url: `/api/tickets/${TEST_IDS.ticket}/refund`,
				payload: {},
			});

			expect(res.statusCode).toBe(401);
		});
	});
});
