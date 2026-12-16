// index.ts
import type { FastifyInstance, preHandlerHookHandler } from 'fastify';
import type { Database } from '../../db/index.js';
import { createStationsController } from './controllers/stations.controller.js';
import { createStationsRepository } from './repositories/stations.repository.js';
import { stationsRoutes } from './routes/stations.route.js';
import { createStationsService } from './services/stations.service.js';

export interface StationsModuleOptions {
	db: Database;
	preHandler?: preHandlerHookHandler;
}

export function createStationsModule(opts: StationsModuleOptions) {
	const repository = createStationsRepository(opts.db);
	const service = createStationsService(repository);
	const controller = createStationsController(service);
	return { repository, service, controller };
}

export async function stationsModule(app: FastifyInstance, opts: StationsModuleOptions) {
	const { controller } = createStationsModule(opts);
	await stationsRoutes(app, { controller, preHandler: opts.preHandler });
}