import type {
	ContextConfigDefault,
	FastifyReply,
	FastifyRequest,
	FastifySchema,
	RawReplyDefaultExpression,
	RawRequestDefaultExpression,
	RawServerDefault,
	RouteGenericInterface,
} from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';

import type { checkoutSessionSchema, paymentWebhookSchema } from '../schemas/payments.schemas.js';
import type { PaymentsService } from '../services/payments.service.js';

type ZodRequest<TSchema extends FastifySchema> = FastifyRequest<
	RouteGenericInterface,
	RawServerDefault,
	RawRequestDefaultExpression,
	TSchema,
	ZodTypeProvider
>;

type ZodReply<TSchema extends FastifySchema> = FastifyReply<
	RouteGenericInterface,
	RawServerDefault,
	RawRequestDefaultExpression,
	RawReplyDefaultExpression,
	ContextConfigDefault,
	TSchema,
	ZodTypeProvider
>;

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
	return {
		async checkout(
			request: ZodRequest<typeof checkoutSessionSchema>,
			reply: ZodReply<typeof checkoutSessionSchema>,
		) {
			const session = await service.checkout(resolveUserId(request), request.params.ticketId);
			return reply.status(200).send(session);
		},

		async webhook(
			request: ZodRequest<typeof paymentWebhookSchema>,
			reply: ZodReply<typeof paymentWebhookSchema>,
		) {
			const result = await service.handleWebhook(request.headers['x-signature'], request.body);
			return reply.status(200).send(result);
		},
	};
}

export type PaymentsController = ReturnType<typeof createPaymentsController>;