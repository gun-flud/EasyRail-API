import type { FastifyInstance, preHandlerHookHandler } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';

import type { RefundsController } from '../controllers/refunds.controller.js';
import { refundTicketSchema } from '../schemas/refunds.schemas.js';

export interface RefundsRoutesOptions {
	controller: RefundsController;
	preHandler?: preHandlerHookHandler;
}

export async function refundsRoutes(app: FastifyInstance, opts: RefundsRoutesOptions) {
	const server = app.withTypeProvider<ZodTypeProvider>();
	const preHandler = opts.preHandler ? [opts.preHandler] : undefined;

	server.post(
		'/tickets/:ticketId/refund',
		{ preHandler, schema: refundTicketSchema },
		opts.controller.refund,
	);
}

export default refundsRoutes;