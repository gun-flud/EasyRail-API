import type { preHandlerHookHandler } from 'fastify';
import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';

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

export const analyticsModule: FastifyPluginAsyncZod<AnalyticsModuleOptions> = async (
	app,
	opts,
) => {
	const { controller } = createAnalyticsModule(opts);
	await app.register(analyticsRoutes, { controller, preHandler: opts.preHandler });
};