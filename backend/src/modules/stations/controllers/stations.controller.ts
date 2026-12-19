import type { ZodReply, ZodRequest } from '../../../shared/types/fastify.js';
import type { createStationSchema, searchStationsSchema } from '../schemas/stations.schemas.js';
import type { StationsService } from '../services/stations.service.js';

export function createStationsController(service: StationsService) {
	return {
		async search(
			request: ZodRequest<typeof searchStationsSchema>,
			reply: ZodReply<typeof searchStationsSchema>,
		) {
			const items = await service.search(request.query);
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