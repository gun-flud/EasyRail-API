import type { preHandlerHookHandler } from 'fastify';
import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';

import type { Database } from '../../db/index.js';
import { createRefundsController } from './controllers/refunds.controller.js';
import type { ResolveUserId } from './controllers/refunds.controller.js';
import { createRefundsRepository } from './repositories/refunds.repository.js';
import refundsRoutes from './routes/refunds.routes.js';
import { createRefundsService } from './services/refunds.service.js';

export interface RefundsModuleOptions {
	db?: Database;
	preHandler?: preHandlerHookHandler;
	resolveUserId?: ResolveUserId;
}

export function createRefundsModule(opts: RefundsModuleOptions) {
	if (!opts.db) {
		throw new Error('Refunds module requires a database');
	}

	const repository = createRefundsRepository(opts.db);
	const service = createRefundsService(repository);
	const controller = createRefundsController(service, opts.resolveUserId);

	return { repository, service, controller };
}

export const refundsModule: FastifyPluginAsyncZod<RefundsModuleOptions> = async (app, opts) => {
	const { controller } = createRefundsModule({
		db: app.db,
		preHandler: opts.preHandler,
		resolveUserId: opts.resolveUserId,
	});
	await app.register(refundsRoutes, { controller, preHandler: opts.preHandler });
};