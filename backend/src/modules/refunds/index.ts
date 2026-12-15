import type { FastifyInstance, preHandlerHookHandler } from 'fastify';

import type { Database } from '../../db/index.js';
import { createRefundsController } from './controllers/refunds.controller.js';
import type { ResolveUserId } from './controllers/refunds.controller.js';
import { createRefundsRepository } from './repositories/refunds.repository.js';
import { refundsRoutes } from './routes/refunds.routes.js';
import { createRefundsService } from './services/refunds.service.js';

export interface RefundsModuleOptions {
	db: Database;
	preHandler?: preHandlerHookHandler;
	resolveUserId?: ResolveUserId;
}

export function createRefundsModule(opts: RefundsModuleOptions) {
	const repository = createRefundsRepository(opts.db);
	const service = createRefundsService(repository);
	const controller = createRefundsController(service, opts.resolveUserId);

	return { repository, service, controller };
}

export async function refundsModule(app: FastifyInstance, opts: RefundsModuleOptions) {
	const { controller } = createRefundsModule(opts);
	await refundsRoutes(app, { controller, preHandler: opts.preHandler });
}