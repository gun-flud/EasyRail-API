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

import type {
	createPassengerSchema,
	deletePassengerSchema,
	listPassengersSchema,
} from '../schemas/passengers.schemas.js';
import type { PassengersService } from '../services/passengers.service.js';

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

export function createPassengersController(
	service: PassengersService,
	resolveUserId: ResolveUserId = defaultResolveUserId,
) {
	return {
		async list(
			request: ZodRequest<typeof listPassengersSchema>,
			reply: ZodReply<typeof listPassengersSchema>,
		) {
			const result = await service.list(resolveUserId(request), request.query);
			return reply.status(200).send(result);
		},

		async create(
			request: ZodRequest<typeof createPassengerSchema>,
			reply: ZodReply<typeof createPassengerSchema>,
		) {
			const created = await service.create(resolveUserId(request), request.body);
			return reply.status(201).send(created);
		},

		async remove(
			request: ZodRequest<typeof deletePassengerSchema>,
			reply: ZodReply<typeof deletePassengerSchema>,
		) {
			await service.remove(resolveUserId(request), request.params.passengerId);
			return reply.status(204).send();
		},
	};
}