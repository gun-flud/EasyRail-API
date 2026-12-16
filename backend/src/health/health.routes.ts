import type { FastifyInstance } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';

import { getHealth, getReadiness } from './health.controller.js';
import { getHealthSchema, getReadinessSchema } from './health.schemas.js';

export async function healthRoutes(app: FastifyInstance) {
	const server = app.withTypeProvider<ZodTypeProvider>();

	server.get('/', { schema: getHealthSchema }, getHealth);

	if (app.hasDecorator('pool')) {
		server.get('/ready', { schema: getReadinessSchema }, getReadiness);
	}
}