import type { FastifyInstance, preHandlerHookHandler } from 'fastify';
import type { Database } from '../../db/index.js';
import { createAttendantController } from './controllers/attendant.controller.js';
import { createAttendantRepository } from './repositories/attendant.repository.js';
import { attendantRoutes } from './routes/attendant.route.js';
import { createAttendantService } from './services/attendant.service.js';

export interface AttendantModuleOptions {
	db: Database;
	preHandler?: preHandlerHookHandler;
}

export function createAttendantModule(opts: AttendantModuleOptions) {
	const repository = createAttendantRepository(opts.db);
	const service = createAttendantService(repository);
	const controller = createAttendantController(service);
	return { repository, service, controller };
}

export async function attendantModule(app: FastifyInstance, opts: AttendantModuleOptions) {
	const { controller } = createAttendantModule(opts);
	await attendantRoutes(app, { controller, preHandler: opts.preHandler });
}