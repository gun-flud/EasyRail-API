import type { ZodReply, ZodRequest } from '../../../shared/types/fastify.js';
import type { 
			getTripAvailableSeatsSchema, 
            getTripScheduleSchema, 
            getTripsSchema } from '../schemas/trips.schemas.js';
import type { TripsService } from '../services/trips.service.js';

export function createTripsController(service: TripsService) {
	const getTrips = async (
		req: ZodRequest<typeof getTripsSchema>,
		reply: ZodReply<typeof getTripsSchema>,
	) => {
		const trips = await service.getTrips(req.query);
		return reply.code(200).send(trips);
	};

	const getSchedule = async (
		req: ZodRequest<typeof getTripScheduleSchema>,
		reply: ZodReply<typeof getTripScheduleSchema>,
	) => {
		const schedule = await service.getTripSchedule(req.params.tripId);
		return reply.code(200).send(schedule);
	};

	const getAvailableSeats = async (
		req: ZodRequest<typeof getTripAvailableSeatsSchema>,
		reply: ZodReply<typeof getTripAvailableSeatsSchema>,
	) => {
		const seats = await service.getTripAvailableSeats(req.params.tripId, req.query);
		return reply.code(200).send(seats);
	};

	return {
		getTrips,
		getSchedule,
		getAvailableSeats,
	};
}

export type TripsController = ReturnType<typeof createTripsController>;