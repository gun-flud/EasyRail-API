import { isPostgresError } from '../../../db/errors.js';
import {
	BadRequestError,
	ConflictError,
	ForbiddenError,
	NotFoundError,
	UnauthorizedError,
} from '../../../shared/errors/app-error.js';
import type { RefundsRepository } from '../repositories/refunds.repository.js';
import type { RefundBodyInput, RefundDto } from '../schemas/refunds.schemas.js';
import { calculateRefundAmount, isRefundAllowed } from './refunds.domain.js';

function assertUserId(userId?: string): string {
	if (!userId) {
		throw new UnauthorizedError();
	}
	return userId;
}

function getPgErrorCode(error: unknown): string | undefined {
	if (isPostgresError(error)) {
		return error.code;
	}
	if (
		typeof error === 'object' &&
		error !== null &&
		'cause' in error &&
		isPostgresError(error.cause)
	) {
		return error.cause.code;
	}
	return undefined;
}

export function createRefundsService(
	repository: RefundsRepository,
	getNow: () => Date = () => new Date(),
) {
	return {
		async refundTicket(
			userId: string | undefined,
			ticketId: string,
			input: RefundBodyInput,
		): Promise<RefundDto> {
			const ownerId = assertUserId(userId);

			try {
				return await repository.withTransaction(async txRepo => {
					const ticket = await txRepo.findTicketForRefund(ticketId);
					if (!ticket) {
						throw new NotFoundError('Ticket not found');
					}
					if (ticket.ownerUserId !== ownerId) {
						throw new ForbiddenError('You do not own this ticket');
					}
					if (ticket.ticketStatus !== 'PAID') {
						throw new ConflictError('Only paid tickets can be refunded');
					}

					const now = getNow();
					if (!isRefundAllowed(ticket.departureTime, now)) {
						throw new BadRequestError('Refunds are only allowed at least 2 hours before departure');
					}

					const amount = calculateRefundAmount(ticket.price, ticket.departureTime, now);
					const updated = await txRepo.markTicketReturned(ticketId);
					if (!updated) {
						throw new ConflictError('Ticket status changed during refund');
					}

					return txRepo.createRefund({
						ticketId,
						amount,
						reason: input.reason ?? null,
					});
				});
			} catch (error) {
				if (getPgErrorCode(error) === '23505') {
					throw new ConflictError('Ticket has already been refunded');
				}
				throw error;
			}
		},
	};
}

export type RefundsService = ReturnType<typeof createRefundsService>;