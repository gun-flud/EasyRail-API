import type { ZodReply, ZodRequest } from '../../../shared/types/fastify.js';
import type { checkoutSessionSchema, paymentWebhookSchema } from '../schemas/payments.schemas.js';
import type { PaymentsService } from '../services/payments.service.js';

export interface RequestWithUser {
	id: string;
	user?: { userId?: string } | null;
}

export type ResolveUserId = (request: RequestWithUser) => string | undefined;

export function defaultResolveUserId(request: RequestWithUser): string | undefined {
	return request.user?.userId;
}

export function createPaymentsController(
	service: PaymentsService,
	resolveUserId: ResolveUserId = defaultResolveUserId,
) {
	const checkout = async (
		request: ZodRequest<typeof checkoutSessionSchema>,
		reply: ZodReply<typeof checkoutSessionSchema>,
	) => {
		const session = await service.checkout(resolveUserId(request), request.params.ticketId);
		return reply.code(200).send(session);
	};

	const webhook = async (
		request: ZodRequest<typeof paymentWebhookSchema>,
		reply: ZodReply<typeof paymentWebhookSchema>,
	) => {
		const result = await service.handleWebhook(request.headers['x-signature'], request.body);
		return reply.code(200).send(result);
	};

	return {
		checkout,
		webhook,
	};
}

export type PaymentsController = ReturnType<typeof createPaymentsController>;
