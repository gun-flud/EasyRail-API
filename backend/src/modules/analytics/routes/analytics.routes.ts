import type { FastifyInstance, preHandlerHookHandler } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';

import type { AnalyticsController } from '../controllers/analytics.controller.js';
import {
	occupancyReportSchema,
	popularRoutesReportSchema,
	priceDeviationsReportSchema,
	refundsReportSchema,
	ticketsSummaryReportSchema,
} from '../schemas/analytics.schemas.js';

export interface AnalyticsRoutesOptions {
	controller: AnalyticsController;
	preHandler?: preHandlerHookHandler;
}

export async function analyticsRoutes(app: FastifyInstance, opts: AnalyticsRoutesOptions) {
	const server = app.withTypeProvider<ZodTypeProvider>();
	const preHandler = opts.preHandler ? [opts.preHandler] : undefined;

	server.get(
		'/occupancy',
		{ preHandler, schema: occupancyReportSchema },
		opts.controller.getOccupancy,
	);

	server.get(
		'/refunds',
		{ preHandler, schema: refundsReportSchema },
		opts.controller.getRefunds,
	);

	server.get(
		'/popular-routes',
		{ preHandler, schema: popularRoutesReportSchema },
		opts.controller.getPopularRoutes,
	);

	server.get(
		'/tickets-summary',
		{ preHandler, schema: ticketsSummaryReportSchema },
		opts.controller.getTicketsSummary,
	);

	server.get(
		'/price-deviations',
		{ preHandler, schema: priceDeviationsReportSchema },
		opts.controller.getPriceDeviations,
	);
}