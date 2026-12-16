import type { FastifyInstance, preHandlerHookHandler } from 'fastify';

import type { Database } from '../../db/index.js';
import { createAnalyticsController } from './controllers/analytics.controller.js';
import type { ResolveUser } from './controllers/analytics.controller.js';
import { createAnalyticsRepository } from './repositories/analytics.repository.js';
import { analyticsRoutes } from './routes/analytics.routes.js';
import { createAnalyticsService } from './services/analytics.service.js';

export interface AnalyticsModuleOptions {
	db: Database;
	preHandler?: preHandlerHookHandler;
	resolveUser?: ResolveUser;
}

export function createAnalyticsModule(opts: AnalyticsModuleOptions) {
	const repository = createAnalyticsRepository(opts.db);
	const service = createAnalyticsService(repository);
	const controller = createAnalyticsController(service, opts.resolveUser);

	return { repository, service, controller };
}

export async function analyticsModule(app: FastifyInstance, opts: AnalyticsModuleOptions) {
	const { controller } = createAnalyticsModule(opts);
	await analyticsRoutes(app, { controller, preHandler: opts.preHandler });
}