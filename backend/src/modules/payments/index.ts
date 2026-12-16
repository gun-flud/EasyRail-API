import type { preHandlerHookHandler } from 'fastify';
import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';

import type { Database } from '../../db/index.js';
import { createPaymentsController } from './controllers/payments.controller.js';
import type { ResolveUserId } from './controllers/payments.controller.js';
import { createPaymentsRepository } from './repositories/payments.repository.js';
import paymentsRoutes from './routes/payments.routes.js';
import { createPaymentsService } from './services/payments.service.js';
import type { PaymentsServiceDeps } from './services/payments.service.js';

export interface PaymentsModuleOptions {
	db?: Database;
	webhookSecret?: string;
	preHandler?: preHandlerHookHandler;
	resolveUserId?: ResolveUserId;
	gateway?: PaymentsServiceDeps['gateway'];
	pdfGenerator?: PaymentsServiceDeps['pdfGenerator'];
	notifier?: PaymentsServiceDeps['notifier'];
}

export function createPaymentsModule(opts: PaymentsModuleOptions) {
	if (!opts.db) {
		throw new Error('Payments module requires a database');
	}

	const repository = createPaymentsRepository(opts.db);
	const service = createPaymentsService(repository, {
		webhookSecret:
			opts.webhookSecret ??
			process.env.PAYMENT_WEBHOOK_SECRET ??
			process.env.WEBHOOK_SECRET ??
			'easyrail_dev_webhook_secret',
		gateway: opts.gateway,
		pdfGenerator: opts.pdfGenerator,
		notifier: opts.notifier,
	});
	const controller = createPaymentsController(service, opts.resolveUserId);

	return { repository, service, controller };
}

export const paymentsModule: FastifyPluginAsyncZod<PaymentsModuleOptions> = async (app, opts) => {
	const { controller } = createPaymentsModule({
		db: app.db,
		webhookSecret: opts.webhookSecret,
		preHandler: opts.preHandler,
		resolveUserId: opts.resolveUserId,
		gateway: opts.gateway,
		pdfGenerator: opts.pdfGenerator,
		notifier: opts.notifier,
	});
	await app.register(paymentsRoutes, { controller, preHandler: opts.preHandler });
};