import type { ZodReply, ZodRequest } from '../../../shared/types/fastify.js';
import type { refundTicketSchema } from '../schemas/refunds.schemas.js';
import type { RefundsService } from '../services/refunds.service.js';

export interface RequestWithUser {
	id: string;
	user?: { userId?: string } | null;
}

export type ResolveUserId = (request: RequestWithUser) => string | undefined;

export function defaultResolveUserId(request: RequestWithUser): string | undefined {
	return request.user?.userId;
}

export function createRefundsController(
	service: RefundsService,
	resolveUserId: ResolveUserId = defaultResolveUserId,
) {
	return {
		async refund(
			request: ZodRequest<typeof refundTicketSchema>,
			reply: ZodReply<typeof refundTicketSchema>,
		) {
			const refund = await service.refundTicket(
				resolveUserId(request),
				request.params.ticketId,
				request.body,
			);
			return reply.status(200).send(refund);
		},
	};
}

export type RefundsController = ReturnType<typeof createRefundsController>;