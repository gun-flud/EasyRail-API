import Fastify from 'fastify';
import type { Pool } from 'pg';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';
import { serializerCompiler, validatorCompiler } from 'fastify-type-provider-zod';

import type { Logger } from './config/logger.js';
import { healthRoutes, readinessRoutes } from './health/health.routes.js';
import { errorHandler } from './shared/errors/errorHandler.js';
import { logger } from './config/logger.js';
import dbPlugin from './plugins/db.js';
import swagger from './plugins/swagger.js';
import apiRoutes from './modules/index.js';

export interface BuildAppOptions {
	logger?: Logger | boolean;
	pool?: Pool;
	databaseUrl?: string;
}

function resolveLoggerOptions(loggerOpt?: Logger | boolean) {
	return typeof loggerOpt === 'boolean'
		? { logger: loggerOpt }
		: { loggerInstance: loggerOpt ?? logger };
}

export async function buildApp(options: BuildAppOptions = {}) {
	const app = Fastify(resolveLoggerOptions(options.logger)).withTypeProvider<ZodTypeProvider>();

	app.setValidatorCompiler(validatorCompiler);
	app.setSerializerCompiler(serializerCompiler);

	app.setErrorHandler(errorHandler);

	await app.register(swagger);

	await app.register(healthRoutes, { prefix: '/health' });

	if (options.pool || options.databaseUrl) {
		await app.register(dbPlugin, {
			pool: options.pool,
			connectionString: options.databaseUrl,
		});

		await app.register(readinessRoutes, { prefix: '/health' });
		await app.register(apiRoutes, { prefix: '/api' });
	}

	return app;
}