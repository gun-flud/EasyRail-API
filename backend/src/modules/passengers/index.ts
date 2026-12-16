import type { preHandlerHookHandler } from 'fastify';
import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';

import type { Database } from '../../db/index.js';
import { createPassengersController } from './controllers/passengers.controller.js';
import type { ResolveUserId } from './controllers/passengers.controller.js';
import { createPassengersRepository } from './repositories/passengers.repository.js';
import passengersRoutes from './routes/passengers.routes.js';
import { createPassengersService } from './services/passengers.service.js';

export interface PassengersModuleOptions {
	db?: Database;
	preHandler?: preHandlerHookHandler;
	resolveUserId?: ResolveUserId;
}

export function createPassengersModule(db: Database, resolveUserId?: ResolveUserId) {
	const repository = createPassengersRepository(db);
	const service = createPassengersService(repository);
	const controller = createPassengersController(service, resolveUserId);

	return { repository, service, controller };
}

export const passengersModule: FastifyPluginAsyncZod<PassengersModuleOptions> = async (
	app,
	opts,
) => {
	const { controller } = createPassengersModule(opts.db ?? app.db, opts.resolveUserId);

	if (opts.preHandler) {
		app.addHook('preHandler', opts.preHandler);
	}

	await app.register(passengersRoutes, { controller });
};
