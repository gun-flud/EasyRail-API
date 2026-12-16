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
import type { verifyTicketSchema } from '../schemas/attendant.schema.js';
import type { AttendantService } from '../services/attendant.service.js';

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

export function createAttendantController(service: AttendantService) {
	return {
		async verifyTicket(
			request: ZodRequest<typeof verifyTicketSchema>,
			reply: ZodReply<typeof verifyTicketSchema>,
		) {
			const result = await service.verifyTicket(request.body);
			request.log.info(
				{
					ticketId: result.ticketId,
					tripId: result.tripId,
					boardedAt: result.boardedAt,
				},
				'Ticket verified and passenger boarded',
			);
			return reply.status(200).send(result);
		},
	};
}

export type AttendantController = ReturnType<typeof createAttendantController>;