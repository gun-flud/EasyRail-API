import {
	BadRequestError,
	ConflictError,
	NotFoundError,
} from '../../../shared/errors/app-error.js';
import type { AttendantRepository } from '../repositories/attendant.repository.js';
import type { VerifyTicketDto, VerifyTicketInput } from '../schemas/attendant.schemas.js';

export function createAttendantService(repository: AttendantRepository) {
	return {
		async verifyTicket(input: VerifyTicketInput): Promise<VerifyTicketDto> {
			const ticket = await repository.findTicketById(input.ticketId);

			if (!ticket) {
				throw new NotFoundError('Ticket not found');
			}

			if (ticket.tripId !== input.tripId) {
				throw new BadRequestError('Ticket belongs to a different trip');
			}

			if (ticket.ticketStatus !== 'PAID') {
				throw new BadRequestError(
					`Ticket is not valid for boarding (current status: ${ticket.ticketStatus})`,
				);
			}

			if (ticket.boardedAt !== null) {
				throw new ConflictError('Ticket has already been scanned for boarding');
			}

			const boarded = await repository.markAsBoarded(input.ticketId, input.tripId);
			if (!boarded) {
				throw new ConflictError('Ticket has already been scanned for boarding');
			}

			return {
				ticketId: ticket.ticketId,
				tripId: ticket.tripId,
				ticketStatus: 'PAID',
				boardedAt: boarded.boardedAt,
				passengerName: ticket.passengerName,
				passengerLastname: ticket.passengerLastname,
				carriageNumber: ticket.carriageNumber,
				seatNumber: ticket.seatNumber,
				fromStationName: ticket.fromStationName,
				toStationName: ticket.toStationName,
			};
		},
	};
}

export type AttendantService = ReturnType<typeof createAttendantService>;