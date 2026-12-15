import type { FastifyInstance, FastifyPluginAsync, FastifyReply, FastifyRequest } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';
import { z } from 'zod';

import { StationsController } from '../controllers/stations.controller.js';
import { StationsRepository } from '../repositories/stations.repository.js';
import {
	createStationBodySchema,
	searchStationsQuerySchema,
	stationResponseSchema,
} from '../schemas/stations.schema.js';
import { StationsService } from '../services/stations.service.js';

export interface StationsPluginOptions {
	stationsService?: StationsService;
}

const errorResponseSchema = z.object({
	statusCode: z.number(),
	error: z.string(),
	message: z.string(),
});

export async function requireAdminGuard(req: FastifyRequest, reply: FastifyReply): Promise<void> {
	const user = (req as FastifyRequest & { user?: { userRole?: string; role?: string } }).user;
	if (!user) {
		await reply.code(401).send({
			statusCode: 401,
			error: 'Unauthorized',
			message: 'Потрібна автентифікація',
		});
		return;
	}

	const role = user.userRole ?? user.role;
	if (role !== 'ADMIN') {
		await reply.code(403).send({
			statusCode: 403,
			error: 'Forbidden',
			message: 'Доступ дозволено лише адміністраторам',
		});
	}
}

export const stationsRoutes: FastifyPluginAsync<StationsPluginOptions> = async (
	app: FastifyInstance,
	opts,
) => {
	const typedApp = app.withTypeProvider<ZodTypeProvider>();
	const service =
		opts.stationsService ?? new StationsService(new StationsRepository(app.db));
	const controller = new StationsController(service);

	typedApp.get(
		'/',
		{
			schema: {
				tags: ['Stations'],
				summary: 'Пошук залізничних станцій за назвою або містом',
				querystring: searchStationsQuerySchema,
				response: {
					200: z.array(stationResponseSchema),
				},
			},
		},
		controller.getStations,
	);

	typedApp.post(
		'/',
		{
			preHandler: [requireAdminGuard],
			schema: {
				tags: ['Stations'],
				summary: 'Створення нової станції (лише ADMIN)',
				body: createStationBodySchema,
				response: {
					201: stationResponseSchema,
					401: errorResponseSchema,
					403: errorResponseSchema,
					409: errorResponseSchema,
				},
			},
		},
		controller.createStation,
	);
};