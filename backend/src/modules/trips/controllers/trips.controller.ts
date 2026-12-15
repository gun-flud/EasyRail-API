import type { ZodReply, ZodRequest } from '../../../shared/types/fastify.js';
import type { searchTripsSchema, 
            getScheduleSchema, 
            getTripSeatsSchema } from '../schemas/trips.schemas.js';
import type { TripsService } from '../services/trips.service.js';

export function createTripsController(service: TripsService) {
	const search = async (
		req: ZodRequest<typeof searchTripsSchema>,
		reply: ZodReply<typeof searchTripsSchema>,
	) => {
		const trips = await service.searchTrips(req.query);
		return reply.code(200).send(trips);
	};

	const getSchedule = async (
		req: ZodRequest<typeof getScheduleSchema>,
		reply: ZodReply<typeof getScheduleSchema>,
	) => {
		const schedule = await service.getSchedule(req.params.tripId);
		return reply.code(200).send(schedule);
	};

	const getSeats = async (
		req: ZodRequest<typeof getTripSeatsSchema>,
		reply: ZodReply<typeof getTripSeatsSchema>,
	) => {
		const seats = await service.getAvailableSeats(req.params.tripId, req.query);
		return reply.code(200).send(seats);
	};

	return {
		search,
		getSchedule,
		getSeats,
	};
}

export type TripsController = ReturnType<typeof createTripsController>;