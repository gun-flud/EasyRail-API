import {
	BadRequestError,
	ForbiddenError,
	UnauthorizedError,
} from '../../../shared/errors/app-error.js';
import type { AnalyticsRepository } from '../repositories/analytics.repository.js';
import type {
	OccupancyItemDto,
	OccupancyQueryInput,
	PopularRouteItemDto,
	PriceDeviationItemDto,
	RefundReportItemDto,
	ReportQueryInput,
	TicketsSummaryItemDto,
	TicketsSummaryQueryInput,
} from '../schemas/analytics.schemas.js';

export interface AuthUserContext {
	userId?: string;
	role?: string;
	userRole?: string;
}

const DEFAULT_FROM_ISO = '1970-01-01T00:00:00.000Z';
const DEFAULT_TO_ISO = '2100-01-01T00:00:00.000Z';

export function calculatePercentage(part: number, total: number): number {
	if (total <= 0) {
		return 0;
	}
	return Math.round((part * 10000) / total) / 100;
}

function assertAdmin(user?: AuthUserContext | null): void {
	if (!user?.userId) {
		throw new UnauthorizedError();
	}
	const role = user.role ?? user.userRole;
	if (role !== 'ADMIN') {
		throw new ForbiddenError('Admin access required');
	}
}

function parseDateRange(fromDate?: string, toDate?: string): { fromIso: string; toIso: string } {
	const fromIso = fromDate ? new Date(fromDate).toISOString() : DEFAULT_FROM_ISO;
	const toIso = toDate ? new Date(toDate).toISOString() : DEFAULT_TO_ISO;

	if (new Date(fromIso).getTime() > new Date(toIso).getTime()) {
		throw new BadRequestError('fromDate must be less than or equal to toDate');
	}

	return { fromIso, toIso };
}

export function createAnalyticsService(repository: AnalyticsRepository) {
	return {
		async getOccupancyReport(
			user: AuthUserContext | null | undefined,
			query: OccupancyQueryInput,
		): Promise<{ items: OccupancyItemDto[] }> {
			assertAdmin(user);
			const { fromIso, toIso } = parseDateRange(query.fromDate, query.toDate);
			const rows = await repository.findTripOccupancy({
				fromIso,
				toIso,
				minTickets: query.minTickets,
				limit: query.limit,
				offset: query.offset,
			});

			return {
				items: rows.map(row => ({
					...row,
					occupancyPercent: calculatePercentage(row.paidTickets, row.totalSeats),
				})),
			};
		},

		async getRefundsReport(
			user: AuthUserContext | null | undefined,
			query: ReportQueryInput,
		): Promise<{ items: RefundReportItemDto[] }> {
			assertAdmin(user);
			const { fromIso, toIso } = parseDateRange(query.fromDate, query.toDate);
			const rows = await repository.findRefundsReport({
				fromIso,
				toIso,
				limit: query.limit,
				offset: query.offset,
			});

			return {
				items: rows.map(row => ({
					...row,
					refundRatePercent: calculatePercentage(row.refundCount, row.totalSoldTickets),
				})),
			};
		},

		async getPopularRoutesReport(
			user: AuthUserContext | null | undefined,
			query: ReportQueryInput,
		): Promise<{ items: PopularRouteItemDto[] }> {
			assertAdmin(user);
			const { fromIso, toIso } = parseDateRange(query.fromDate, query.toDate);
			const items = await repository.findPopularRoutes({
				fromIso,
				toIso,
				limit: query.limit,
				offset: query.offset,
			});

			return { items };
		},

		async getTicketsSummaryReport(
			user: AuthUserContext | null | undefined,
			query: TicketsSummaryQueryInput,
		): Promise<{ items: TicketsSummaryItemDto[] }> {
			assertAdmin(user);
			const { fromIso, toIso } = parseDateRange(query.fromDate, query.toDate);
			const items = await repository.findTicketsSummary({ fromIso, toIso });

			return { items };
		},

		async getPriceDeviationsReport(
			user: AuthUserContext | null | undefined,
			query: ReportQueryInput,
		): Promise<{ items: PriceDeviationItemDto[] }> {
			assertAdmin(user);
			const { fromIso, toIso } = parseDateRange(query.fromDate, query.toDate);
			const items = await repository.findPriceDeviations({
				fromIso,
				toIso,
				limit: query.limit,
				offset: query.offset,
			});

			return { items };
		},
	};
}

export type AnalyticsService = ReturnType<typeof createAnalyticsService>;