import Fastify from 'fastify';
import type { Pool } from 'pg';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';
import { serializerCompiler, validatorCompiler } from 'fastify-type-provider-zod';

import type { Logger } from './config/logger.js';
import { checkDbConnection } from './db/pool.js';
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

	//окремий health файл
	app.get('/health', {schema: {tags: ['System']}} , () => {
		return { status: 'ok' };
	});

	if (options.pool || options.databaseUrl) {
		await app.register(dbPlugin, {
			pool: options.pool,
			connectionString: options.databaseUrl,
		});
		
		app.get('/health/ready', {schema: {tags: ['System']}}, async (_request, reply) => {
			try {
				await checkDbConnection(app.pool);
				return { status: 'ok', db: 'healthy' };
			} catch (err) {
				app.log.error(err, 'Database readiness check failed');
				return reply.status(503).send({ status: 'error', db: 'unhealthy' });
			}
		});

		await app.register(apiRoutes, { prefix: '/api' });
	}

	return app;
}
