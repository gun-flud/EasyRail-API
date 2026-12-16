// routes/stations.routes.ts
import type { FastifyInstance, preHandlerHookHandler } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';
import { ForbiddenError, UnauthorizedError } from '../../../shared/errors/app-error.js';
import type { StationsController } from '../controllers/stations.controller.js';
import { createStationSchema, searchStationsSchema } from '../schemas/stations.schema.js';

export interface StationsRoutesOptions {
	controller: StationsController;
	preHandler?: preHandlerHookHandler;
}

export const requireAdminGuard: preHandlerHookHandler = async request => {
	const user = (request as typeof request & { user?: { userRole?: string; role?: string } }).user;
	if (!user) {
		throw new UnauthorizedError();
	}
	if ((user.userRole ?? user.role) !== 'ADMIN') {
		throw new ForbiddenError('Admin role required');
	}
};

export async function stationsRoutes(app: FastifyInstance, opts: StationsRoutesOptions) {
	const server = app.withTypeProvider<ZodTypeProvider>();
	const adminPreHandler = opts.preHandler
		? [opts.preHandler, requireAdminGuard]
		: [requireAdminGuard];

	server.get('/api/stations', { schema: searchStationsSchema }, opts.controller.search);
	server.post(
		'/api/stations',
		{ preHandler: adminPreHandler, schema: createStationSchema },
		opts.controller.create,
	);
}