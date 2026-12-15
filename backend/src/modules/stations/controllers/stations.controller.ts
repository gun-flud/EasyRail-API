import type { FastifyReply, FastifyRequest } from 'fastify';

import { DuplicateStationError } from '../repositories/stations.repository.js';
import type { CreateStationInput, SearchStationsQuery } from '../schemas/stations.schema.js';
import type { StationsService } from '../services/stations.service.js';

export class StationsController {
	constructor(private readonly stationsService: StationsService) {}

	getStations = async (
		req: FastifyRequest<{ Querystring: SearchStationsQuery }>,
		reply: FastifyReply,
	) => {
		const items = await this.stationsService.searchStations(req.query.q);
		return reply.code(200).send(items);
	};

	createStation = async (
		req: FastifyRequest<{ Body: CreateStationInput }>,
		reply: FastifyReply,
	) => {
		try {
			const created = await this.stationsService.createStation(req.body);
			req.log.info({ stationId: created.stationId }, 'Station created');
			return reply.code(201).send(created);
		} catch (error) {
			if (error instanceof DuplicateStationError) {
				req.log.warn(
					{ stationName: req.body.stationName, city: req.body.city },
					'Duplicate station creation attempt',
				);
				return reply.code(409).send({
					statusCode: 409,
					error: 'Conflict',
					message: error.message,
				});
			}
			throw error;
		}
	};
}