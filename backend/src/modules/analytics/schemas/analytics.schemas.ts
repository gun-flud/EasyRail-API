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

export type ReportQueryInput = z.infer<typeof reportQuerySchema>;
export type OccupancyQueryInput = z.infer<typeof occupancyQuerySchema>;
export type OccupancyItemDto = z.infer<typeof occupancyItemSchema>;
export type RefundReportItemDto = z.infer<typeof refundReportItemSchema>;
export type PopularRouteItemDto = z.infer<typeof popularRouteItemSchema>;