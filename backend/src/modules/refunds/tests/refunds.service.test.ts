import { beforeEach, describe, expect, it, vi } from 'vitest';

import {
	BadRequestError,
	ConflictError,
	ForbiddenError,
	NotFoundError,
	UnauthorizedError,
} from '../../../shared/errors/app-error.js';
import type {
	RefundsRepository,
	RefundsTxRepository,
} from '../repositories/refunds.repository.js';
import { createRefundsService } from '../services/refunds.service.js';

const USER_ID = '0195a1b2-0000-7000-8000-000000000001';
const OTHER_USER_ID = '0195a1b2-0000-7000-8000-000000000002';
const TICKET_ID = '0195a1b2-0000-7000-8000-000000000010';
const REFUND_ID = '0195a1b2-0000-7000-8000-000000000020';
const NOW = new Date('2026-12-20T10:00:00.000Z');

function hoursFromNow(hours: number, offsetMs = 0): Date {
	return new Date(NOW.getTime() + hours * 60 * 60 * 1000 + offsetMs);
}

describe('refunds.service', () => {
	const mockTxRepo = {
		findTicketForRefund: vi.fn<RefundsTxRepository['findTicketForRefund']>(),
		markTicketReturned: vi.fn<RefundsTxRepository['markTicketReturned']>(),
		createRefund: vi.fn<RefundsTxRepository['createRefund']>(),
	};

	const mockRepository: RefundsRepository = {
		withTransaction<T>(fn: (txRepo: RefundsTxRepository) => Promise<T>): Promise<T> {
			return fn(mockTxRepo);
		},
	};

	const service = createRefundsService(mockRepository, () => NOW);

	beforeEach(() => {
		vi.clearAllMocks();
	});

	it('throws UnauthorizedError when userId is missing', async () => {
		await expect(service.refundTicket(undefined, TICKET_ID, {})).rejects.toThrow(UnauthorizedError);
	});

	it('throws NotFoundError when ticket does not exist', async () => {
		mockTxRepo.findTicketForRefund.mockResolvedValueOnce(null);

		await expect(service.refundTicket(USER_ID, TICKET_ID, {})).rejects.toThrow(NotFoundError);
	});

	it('throws ForbiddenError when ticket belongs to another user', async () => {
		mockTxRepo.findTicketForRefund.mockResolvedValueOnce({
			ticketId: TICKET_ID,
			ownerUserId: OTHER_USER_ID,
			ticketStatus: 'PAID',
			price: 10000,
			departureTime: hoursFromNow(10),
		});

		await expect(service.refundTicket(USER_ID, TICKET_ID, {})).rejects.toThrow(ForbiddenError);
		expect(mockTxRepo.markTicketReturned).not.toHaveBeenCalled();
	});

	it('throws ConflictError on double refund when ticket is already RETURNED', async () => {
		mockTxRepo.findTicketForRefund.mockResolvedValueOnce({
			ticketId: TICKET_ID,
			ownerUserId: USER_ID,
			ticketStatus: 'RETURNED',
			price: 10000,
			departureTime: hoursFromNow(10),
		});

		await expect(service.refundTicket(USER_ID, TICKET_ID, {})).rejects.toThrow(ConflictError);
	});

	it('throws BadRequestError when less than 2 hours remain before departure', async () => {
		mockTxRepo.findTicketForRefund.mockResolvedValueOnce({
			ticketId: TICKET_ID,
			ownerUserId: USER_ID,
			ticketStatus: 'PAID',
			price: 10000,
			departureTime: hoursFromNow(2, -1000),
		});

		await expect(service.refundTicket(USER_ID, TICKET_ID, {})).rejects.toThrow(BadRequestError);
	});

	it('refunds 70% at exact 2-hour boundary', async () => {
		const expectedRefund = {
			refundId: REFUND_ID,
			ticketId: TICKET_ID,
			amount: 7000,
			reason: null,
			refundStatus: 'COMPLETED' as const,
			createdAt: NOW.toISOString(),
		};
		mockTxRepo.findTicketForRefund.mockResolvedValueOnce({
			ticketId: TICKET_ID,
			ownerUserId: USER_ID,
			ticketStatus: 'PAID',
			price: 10000,
			departureTime: hoursFromNow(2),
		});
		mockTxRepo.markTicketReturned.mockResolvedValueOnce(true);
		mockTxRepo.createRefund.mockResolvedValueOnce(expectedRefund);

		const result = await service.refundTicket(USER_ID, TICKET_ID, {});

		expect(mockTxRepo.markTicketReturned).toHaveBeenCalledWith(TICKET_ID);
		expect(mockTxRepo.createRefund).toHaveBeenCalledWith({
			ticketId: TICKET_ID,
			amount: 7000,
			reason: null,
		});
		expect(result).toEqual(expectedRefund);
	});

	it('refunds 90% when more than 24 hours remain before departure', async () => {
		const expectedRefund = {
			refundId: REFUND_ID,
			ticketId: TICKET_ID,
			amount: 9000,
			reason: 'Changed plans',
			refundStatus: 'COMPLETED' as const,
			createdAt: NOW.toISOString(),
		};
		mockTxRepo.findTicketForRefund.mockResolvedValueOnce({
			ticketId: TICKET_ID,
			ownerUserId: USER_ID,
			ticketStatus: 'PAID',
			price: 10000,
			departureTime: hoursFromNow(25),
		});
		mockTxRepo.markTicketReturned.mockResolvedValueOnce(true);
		mockTxRepo.createRefund.mockResolvedValueOnce(expectedRefund);

		const result = await service.refundTicket(USER_ID, TICKET_ID, { reason: 'Changed plans' });

		expect(mockTxRepo.createRefund).toHaveBeenCalledWith({
			ticketId: TICKET_ID,
			amount: 9000,
			reason: 'Changed plans',
		});
		expect(result).toEqual(expectedRefund);
	});

	it('throws ConflictError on Drizzle-wrapped duplicate refund error (23505)', async () => {
		const pgError = Object.assign(new Error('unique violation'), { code: '23505' });
		const drizzleError = new Error('Failed query', { cause: pgError });
		mockTxRepo.findTicketForRefund.mockResolvedValueOnce({
			ticketId: TICKET_ID,
			ownerUserId: USER_ID,
			ticketStatus: 'PAID',
			price: 10000,
			departureTime: hoursFromNow(25),
		});
		mockTxRepo.markTicketReturned.mockResolvedValueOnce(true);
		mockTxRepo.createRefund.mockRejectedValueOnce(drizzleError);

		await expect(service.refundTicket(USER_ID, TICKET_ID, {})).rejects.toThrow(ConflictError);
	});
});