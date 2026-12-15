import type { FastifyInstance, preHandlerHookHandler } from 'fastify';

import type { Database } from '../../db/index.js';
import { createPaymentsController } from './controllers/payments.controller.js';
import type { ResolveUserId } from './controllers/payments.controller.js';
import { createPaymentsRepository } from './repositories/payments.repository.js';
import { paymentsRoutes } from './routes/payments.routes.js';
import { createPaymentsService } from './services/payments.service.js';
import type { PaymentsServiceDeps } from './services/payments.service.js';

export interface PaymentsModuleOptions {
	db: Database;
	webhookSecret: string;
	preHandler?: preHandlerHookHandler;
	resolveUserId?: ResolveUserId;
	gateway?: PaymentsServiceDeps['gateway'];
	pdfGenerator?: PaymentsServiceDeps['pdfGenerator'];
	notifier?: PaymentsServiceDeps['notifier'];
}

export function createPaymentsModule(opts: PaymentsModuleOptions) {
	const repository = createPaymentsRepository(opts.db);
	const service = createPaymentsService(repository, {
		webhookSecret: opts.webhookSecret,
		gateway: opts.gateway,
		pdfGenerator: opts.pdfGenerator,
		notifier: opts.notifier,
	});
	const controller = createPaymentsController(service, opts.resolveUserId);

	return { repository, service, controller };
}

export async function paymentsModule(app: FastifyInstance, opts: PaymentsModuleOptions) {
	const { controller } = createPaymentsModule(opts);
	await paymentsRoutes(app, { controller, preHandler: opts.preHandler });
}