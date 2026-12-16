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
import type { createStationSchema, searchStationsSchema } from '../schemas/stations.schema.js';
import type { StationsService } from '../services/stations.service.js';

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

export function createStationsController(service: StationsService) {
	return {
		async search(
			request: ZodRequest<typeof searchStationsSchema>,
			reply: ZodReply<typeof searchStationsSchema>,
		) {
			const items = await service.search(request.query.q);
			return reply.status(200).send(items);
		},

		async create(
			request: ZodRequest<typeof createStationSchema>,
			reply: ZodReply<typeof createStationSchema>,
		) {
			const created = await service.create(request.body);
			return reply.status(201).send(created);
		},
	};
}

export type StationsController = ReturnType<typeof createStationsController>;