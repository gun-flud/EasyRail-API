import type { preHandlerHookHandler } from 'fastify';
import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';

import type { Database } from '../../db/index.js';
import { createStationsController } from './controllers/stations.controller.js';
import { createStationsRepository } from './repositories/stations.repository.js';
import stationsRoutes from './routes/stations.routes.js';
import { createStationsService } from './services/stations.service.js';

export interface StationsModuleOptions {
	db?: Database;
	preHandler?: preHandlerHookHandler;
}

export function createStationsModule(opts: StationsModuleOptions | Database) {
	const options = 'db' in opts ? opts : { db: opts };
	const repository = createStationsRepository(options.db as Database);
	const service = createStationsService(repository);
	const controller = createStationsController(service);
	return { repository, service, controller };
}

export const stationsModule: FastifyPluginAsyncZod<StationsModuleOptions> = async (app, opts) => {
	const { controller } = createStationsModule(opts.db ?? app.db);

	if (opts.preHandler) {
		app.addHook('preHandler', opts.preHandler);
	}

	await app.register(stationsRoutes, { controller });
};