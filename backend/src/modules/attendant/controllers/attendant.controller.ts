import type { ZodReply, ZodRequest } from '../../../shared/types/fastify.js';
import type { verifyTicketSchema } from '../schemas/attendant.schemas.js';
import type { AttendantService } from '../services/attendant.service.js';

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