import type { TicketRefundContext } from '../../repositories/refunds.repository.js';
import type { RefundDto } from '../../schemas/refunds.schemas.js';

export const TEST_IDS = {
	user: '0195a1b2-0000-7000-8000-000000000001',
	otherUser: '0195a1b2-0000-7000-8000-000000000002',
	ticket: '0195a1b2-0000-7000-8000-000000000010',
	refund: '0195a1b2-0000-7000-8000-000000000020',
} as const;

export const NOW = new Date('2026-12-20T10:00:00.000Z');

export function hoursFromNow(hours: number, offsetMs = 0): Date {
	return new Date(NOW.getTime() + hours * 60 * 60 * 1000 + offsetMs);
}

export function buildTicketRefundContext(
	overrides: Partial<TicketRefundContext> = {},
): TicketRefundContext {
	return {
		ticketId: TEST_IDS.ticket,
		ownerUserId: TEST_IDS.user,
		ticketStatus: 'PAID',
		price: 10000,
		departureTime: hoursFromNow(10),
		...overrides,
	};
}

export function buildRefundDto(overrides: Partial<RefundDto> = {}): RefundDto {
	return {
		refundId: TEST_IDS.refund,
		ticketId: TEST_IDS.ticket,
		amount: 7000,
		reason: null,
		refundStatus: 'COMPLETED',
		createdAt: NOW.toISOString(),
		...overrides,
	};
}
