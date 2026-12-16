import type { FastifyInstance, FastifyRequest, preHandlerHookHandler } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';
import { ForbiddenError, UnauthorizedError } from '../../../shared/errors/app-error.js';
import type { AttendantController } from '../controllers/attendant.controller.js';
import { verifyTicketSchema } from '../schemas/attendant.schema.js';

export interface AttendantRoutesOptions {
	controller: AttendantController;
	preHandler?: preHandlerHookHandler;
}

export async function requireConductorGuard(request: FastifyRequest): Promise<void> {
	const user = (request as typeof request & { user?: { userRole?: string; role?: string } }).user;
	if (!user) {
		throw new UnauthorizedError();
	}
	if ((user.userRole ?? user.role) !== 'CONDUCTOR') {
		throw new ForbiddenError('Conductor role required');
	}
}

export async function attendantRoutes(app: FastifyInstance, opts: AttendantRoutesOptions) {
	const server = app.withTypeProvider<ZodTypeProvider>();
	const preHandler = opts.preHandler
		? [opts.preHandler, requireConductorGuard]
		: [requireConductorGuard];

	server.post(
		'/api/attendant/verify-ticket',
		{ preHandler, schema: verifyTicketSchema },
		opts.controller.verifyTicket,
	);
}