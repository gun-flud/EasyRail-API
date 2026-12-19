import * as z from 'zod';

const isoDateString = z
	.string()
	.trim()
	.refine(val => !Number.isNaN(Date.parse(val)), 'Invalid date format');

export const reportQuerySchema = z.object({
	fromDate: isoDateString.optional(),
	toDate: isoDateString.optional(),
	limit: z.coerce.number().int().min(1).max(100).default(20),
	offset: z.coerce.number().int().min(0).default(0),
});

export const occupancyQuerySchema = reportQuerySchema.extend({
	minTickets: z.coerce.number().int().min(0).default(0),
});

export const occupancyItemSchema = z.object({
	tripId: z.uuid(),
	routeNumber: z.string(),
	routeName: z.string(),
	departureTime: z.string(),
	totalSeats: z.number().int().nonnegative(),
	paidTickets: z.number().int().nonnegative(),
	occupancyPercent: z.number().nonnegative(),
});

export const refundReportItemSchema = z.object({
	routeId: z.uuid(),
	routeNumber: z.string(),
	routeName: z.string(),
	totalSoldTickets: z.number().int().nonnegative(),
	refundCount: z.number().int().nonnegative(),
	totalRefundedKopecks: z.number().int().nonnegative(),
	refundRatePercent: z.number().nonnegative(),
	problemRank: z.number().int().positive(),
});

export const popularRouteItemSchema = z.object({
	routeId: z.uuid(),
	routeNumber: z.string(),
	routeName: z.string(),
	paidTickets: z.number().int().nonnegative(),
	revenueKopecks: z.number().int().nonnegative(),
	popularityRank: z.number().int().positive(),
});

export const occupancyReportSchema = {
	tags: ['Analytics'],
	summary: 'Get trip occupancy report (ADMIN)',
	querystring: occupancyQuerySchema,
	response: { 200: z.object({ items: z.array(occupancyItemSchema) }) },
};

export const refundsReportSchema = {
	tags: ['Analytics'],
	summary: 'Get problematic routes by refunds (ADMIN)',
	querystring: reportQuerySchema,
	response: { 200: z.object({ items: z.array(refundReportItemSchema) }) },
};

export const popularRoutesReportSchema = {
	tags: ['Analytics'],
	summary: 'Get popular routes ranking (ADMIN)',
	querystring: reportQuerySchema,
	response: { 200: z.object({ items: z.array(popularRouteItemSchema) }) },
};

export const ticketsSummaryQuerySchema = z.object({
	fromDate: isoDateString.optional(),
	toDate: isoDateString.optional(),
});

export const ticketStatusSchema = z.enum(['HELD', 'PAID', 'RETURNED', 'EXPIRED']);

export const ticketsSummaryItemSchema = z.object({
	ticketStatus: ticketStatusSchema,
	count: z.number().int().nonnegative(),
	totalKopecks: z.number().int().nonnegative(),
	avgKopecks: z.number().int().nonnegative(),
	minKopecks: z.number().int().nonnegative(),
	maxKopecks: z.number().int().nonnegative(),
});

export const priceDeviationItemSchema = z.object({
	ticketId: z.uuid(),
	routeNumber: z.string(),
	routeName: z.string(),
	passengerLastname: z.string(),
	passengerName: z.string(),
	fromStationName: z.string(),
	toStationName: z.string(),
	ticketPriceKopecks: z.number().int().nonnegative(),
	routeAvgPriceKopecks: z.number().int().nonnegative(),
	diffFromRouteAvgKopecks: z.number().int(),
});

export const ticketsSummaryReportSchema = {
	tags: ['Analytics'],
	summary: 'Get tickets summary aggregated by status (ADMIN)',
	querystring: ticketsSummaryQuerySchema,
	response: { 200: z.object({ items: z.array(ticketsSummaryItemSchema) }) },
};

export const priceDeviationsReportSchema = {
	tags: ['Analytics'],
	summary: 'Get ticket price deviations from route average (ADMIN)',
	querystring: reportQuerySchema,
	response: { 200: z.object({ items: z.array(priceDeviationItemSchema) }) },
};

export type ReportQueryInput = z.infer<typeof reportQuerySchema>;
export type OccupancyQueryInput = z.infer<typeof occupancyQuerySchema>;
export type OccupancyItemDto = z.infer<typeof occupancyItemSchema>;
export type RefundReportItemDto = z.infer<typeof refundReportItemSchema>;
export type PopularRouteItemDto = z.infer<typeof popularRouteItemSchema>;

export type TicketsSummaryQueryInput = z.infer<typeof ticketsSummaryQuerySchema>;
export type TicketStatus = z.infer<typeof ticketStatusSchema>;
export type TicketsSummaryItemDto = z.infer<typeof ticketsSummaryItemSchema>;
export type PriceDeviationItemDto = z.infer<typeof priceDeviationItemSchema>;