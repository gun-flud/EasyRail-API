import { beforeEach, describe, expect, it } from 'vitest';

import {
	BadRequestError,
	ConflictError,
	ForbiddenError,
	NotFoundError,
	UnauthorizedError,
} from '../../../../shared/errors/app-error.js';
import { createRefundsService, type RefundsService } from '../../services/refunds.service.js';
import {
	buildRefundDto,
	buildTicketRefundContext,
	hoursFromNow,
	NOW,
	TEST_IDS,
} from '../fixtures/refunds.fixtures.js';
import {
	createMockRefundsRepository,
	type MockRefundsRepository,
	type MockRefundsTxRepository,
} from '../mocks/refunds-repository.mock.js';

describe('use case: refund ticket (refundTicket)', () => {
	let txRepo: MockRefundsTxRepository;
	let repository: MockRefundsRepository;
	let service: RefundsService;

	beforeEach(() => {
		const mocks = createMockRefundsRepository();
		txRepo = mocks.txRepo;
		repository = mocks.repository;
		service = createRefundsService(repository, () => NOW);
	});

	describe('успішні сценарії', () => {
		it('повертає 70% від ціни точно за 2 години до відправлення', async () => {
			// Arrange
			txRepo.findTicketForRefund.mockResolvedValue(
				buildTicketRefundContext({ departureTime: hoursFromNow(2) }),
			);
			txRepo.markTicketReturned.mockResolvedValue(true);
			txRepo.createRefund.mockResolvedValue(buildRefundDto({ amount: 7000 }));

			// Act
			const result = await service.refundTicket(TEST_IDS.user, TEST_IDS.ticket, {});

			// Assert
			expect(txRepo.markTicketReturned).toHaveBeenCalledWith(TEST_IDS.ticket);
			expect(txRepo.createRefund).toHaveBeenCalledWith({
				ticketId: TEST_IDS.ticket,
				amount: 7000,
				reason: null,
			});
			expect(result.amount).toBe(7000);
		});

		it('повертає 90% від ціни та зберігає причину повернення', async () => {
			// Arrange
			txRepo.findTicketForRefund.mockResolvedValue(
				buildTicketRefundContext({ departureTime: hoursFromNow(25) }),
			);
			txRepo.markTicketReturned.mockResolvedValue(true);
			txRepo.createRefund.mockResolvedValue(
				buildRefundDto({ amount: 9000, reason: 'Changed plans' }),
			);

			// Act
			const result = await service.refundTicket(TEST_IDS.user, TEST_IDS.ticket, {
				reason: 'Changed plans',
			});

			// Assert
			expect(txRepo.createRefund).toHaveBeenCalledWith({
				ticketId: TEST_IDS.ticket,
				amount: 9000,
				reason: 'Changed plans',
			});
			expect(result.reason).toBe('Changed plans');
		});
	});

	describe('бізнес-винятки', () => {
		it('викидає UnauthorizedError, якщо користувач не авторизований', async () => {
			await expect(service.refundTicket(undefined, TEST_IDS.ticket, {})).rejects.toThrow(
				UnauthorizedError,
			);
			expect(repository.withTransaction).not.toHaveBeenCalled();
		});

		it('викидає NotFoundError, якщо квиток не знайдено', async () => {
			txRepo.findTicketForRefund.mockResolvedValue(null);

			await expect(
				service.refundTicket(TEST_IDS.user, TEST_IDS.ticket, {}),
			).rejects.toThrow(NotFoundError);
		});

		it('викидає ForbiddenError, якщо квиток належить іншому користувачу', async () => {
			txRepo.findTicketForRefund.mockResolvedValue(
				buildTicketRefundContext({ ownerUserId: TEST_IDS.otherUser }),
			);

			await expect(
				service.refundTicket(TEST_IDS.user, TEST_IDS.ticket, {}),
			).rejects.toThrow(ForbiddenError);
			expect(txRepo.markTicketReturned).not.toHaveBeenCalled();
		});

		it('викидає ConflictError для вже повернутого квитка', async () => {
			txRepo.findTicketForRefund.mockResolvedValue(
				buildTicketRefundContext({ ticketStatus: 'RETURNED' }),
			);

			await expect(
				service.refundTicket(TEST_IDS.user, TEST_IDS.ticket, {}),
			).rejects.toThrow(ConflictError);
		});

		it('викидає BadRequestError менш ніж за 2 години до відправлення', async () => {
			txRepo.findTicketForRefund.mockResolvedValue(
				buildTicketRefundContext({ departureTime: hoursFromNow(2, -1000) }),
			);

			await expect(
				service.refundTicket(TEST_IDS.user, TEST_IDS.ticket, {}),
			).rejects.toThrow(BadRequestError);
		});

		it('викидає ConflictError, якщо оновлення квитка не відбулось', async () => {
			txRepo.findTicketForRefund.mockResolvedValue(buildTicketRefundContext());
			txRepo.markTicketReturned.mockResolvedValue(false);

			await expect(
				service.refundTicket(TEST_IDS.user, TEST_IDS.ticket, {}),
			).rejects.toThrow(ConflictError);
		});

		it('перетворює Drizzle-wrapped duplicate refund error 23505 на ConflictError', async () => {
			const pgError = Object.assign(new Error('unique violation'), { code: '23505' });
			const drizzleError = new Error('Failed query', { cause: pgError });
			txRepo.findTicketForRefund.mockResolvedValue(buildTicketRefundContext());
			txRepo.markTicketReturned.mockResolvedValue(true);
			txRepo.createRefund.mockRejectedValue(drizzleError);

			await expect(
				service.refundTicket(TEST_IDS.user, TEST_IDS.ticket, {}),
			).rejects.toThrow(ConflictError);
		});
	});
});
