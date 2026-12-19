import type {
	ContextConfigDefault,
	FastifyReply,
	FastifyRequest,
	FastifySchema,
	RawReplyDefaultExpression,
	RawRequestDefaultExpression,
	RawServerDefault,
	RouteGenericInterface,
} from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';

import type {
	occupancyReportSchema,
	popularRoutesReportSchema,
	priceDeviationsReportSchema,
	refundsReportSchema,
	ticketsSummaryReportSchema,
} from '../schemas/analytics.schemas.js';
import type { AnalyticsService, AuthUserContext } from '../services/analytics.service.js';

type ZodRequest<TSchema extends FastifySchema> = FastifyRequest<
	RouteGenericInterface,
	RawServerDefault,
	RawRequestDefaultExpression,
	TSchema,
	ZodTypeProvider
>;

type ZodReply<TSchema extends FastifySchema> = FastifyReply<
	RouteGenericInterface,
	RawServerDefault,
	RawRequestDefaultExpression,
	RawReplyDefaultExpression,
	ContextConfigDefault,
	TSchema,
	ZodTypeProvider
>;

export interface RequestWithUser {
	id: string;
	user?: AuthUserContext | null;
}

export type ResolveUser = (request: RequestWithUser) => AuthUserContext | null | undefined;

export function defaultResolveUser(request: RequestWithUser): AuthUserContext | null | undefined {
	return request.user;
}

export function createAnalyticsController(
	service: AnalyticsService,
	resolveUser: ResolveUser = defaultResolveUser,
) {
	return {
		async getOccupancy(
			request: ZodRequest<typeof occupancyReportSchema>,
			reply: ZodReply<typeof occupancyReportSchema>,
		) {
			const result = await service.getOccupancyReport(resolveUser(request), request.query);
			return reply.status(200).send(result);
		},

		async getRefunds(
			request: ZodRequest<typeof refundsReportSchema>,
			reply: ZodReply<typeof refundsReportSchema>,
		) {
			const result = await service.getRefundsReport(resolveUser(request), request.query);
			return reply.status(200).send(result);
		},

		async getPopularRoutes(
			request: ZodRequest<typeof popularRoutesReportSchema>,
			reply: ZodReply<typeof popularRoutesReportSchema>,
		) {
			const result = await service.getPopularRoutesReport(resolveUser(request), request.query);
			return reply.status(200).send(result);
		},

		async getTicketsSummary(
			request: ZodRequest<typeof ticketsSummaryReportSchema>,
			reply: ZodReply<typeof ticketsSummaryReportSchema>,
		) {
			const result = await service.getTicketsSummaryReport(resolveUser(request), request.query);
			return reply.status(200).send(result);
		},

		async getPriceDeviations(
			request: ZodRequest<typeof priceDeviationsReportSchema>,
			reply: ZodReply<typeof priceDeviationsReportSchema>,
		) {
			const result = await service.getPriceDeviationsReport(
				resolveUser(request),
				request.query,
			);
			return reply.status(200).send(result);
		},
	};
}

export type AnalyticsController = ReturnType<typeof createAnalyticsController>;