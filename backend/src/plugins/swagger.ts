import type { FastifyInstance } from 'fastify';
import fp from 'fastify-plugin';
import swagger from '@fastify/swagger';
import swaggerUi from '@fastify/swagger-ui';
import { jsonSchemaTransform } from 'fastify-type-provider-zod';

async function swaggerPlugin(app: FastifyInstance) {
	const swaggerConfig = {
		openapi: {
			openapi: '3.0.0',
			info: {
				title: 'EasyRail-API',
				description: 'EasyRail API is a production-grade railway reservation backend built with Node.js, Fastify, TypeScript, PostgreSQL, Drizzle, and Docker. It eliminates race conditions and overbooking using row-level pessimistic locking, multi-leg segment allocation, outbox patterns, and heavy OLAP analytics.',
				version: '0.1.0',
			},
			tags: [
				{ name: 'System', description: 'Health checks' },
				{ name: 'code', description: 'Code related end-points' },
				{ name: 'trips', description: 'Core search logic'}
			],
			externalDocs: {
				url: 'https://swagger.io',
				description: 'swagger docs',
			},
		},
        transform: jsonSchemaTransform
	};
	await app.register(swagger, swaggerConfig);

	await app.register(swaggerUi, {
		routePrefix: '/docs',
	});
}

export default fp(swaggerPlugin);
