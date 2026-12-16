import type { FastifyInstance, preHandlerHookHandler } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';

import type { PaymentsController } from '../controllers/payments.controller.js';
import { checkoutSessionSchema, paymentWebhookSchema } from '../schemas/payments.schemas.js';

export interface PaymentsRoutesOptions {
	controller: PaymentsController;
	preHandler?: preHandlerHookHandler;
}

export default async function paymentsRoutes(app: FastifyInstance, opts: PaymentsRoutesOptions) {
	const server = app.withTypeProvider<ZodTypeProvider>();
	const preHandler = opts.preHandler ? [opts.preHandler] : undefined;

	server.post(
		'/bookings/:ticketId/checkout',
		{ preHandler, schema: checkoutSessionSchema },
		opts.controller.checkout,
	);

	server.post(
		'/payments/webhook',
		{ schema: paymentWebhookSchema },
		opts.controller.webhook,
	);
}