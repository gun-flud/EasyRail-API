import type { preHandlerHookHandler } from 'fastify';
import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';

import type { Database } from '../../db/index.js';
import { createAttendantController } from './controllers/attendant.controller.js';
import { createAttendantRepository } from './repositories/attendant.repository.js';
import attendantRoutes from './routes/attendant.routes.js';
import { createAttendantService } from './services/attendant.service.js';

export interface AttendantModuleOptions {
	db?: Database;
	preHandler?: preHandlerHookHandler;
}

export function createAttendantModule(db: Database) {
	const repository = createAttendantRepository(db);
	const service = createAttendantService(repository);
	const controller = createAttendantController(service);
	return { repository, service, controller };
}

export const attendantModule: FastifyPluginAsyncZod<AttendantModuleOptions> = async (app, opts) => {
	const { controller } = createAttendantModule(opts.db ?? app.db);

	if (opts.preHandler) {
		app.addHook('preHandler', opts.preHandler);
	}

	await app.register(attendantRoutes, { controller });
};