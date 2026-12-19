import { beforeEach, describe, expect, it, vi } from 'vitest';

import {
	BadRequestError,
	ForbiddenError,
	UnauthorizedError,
} from '../../../shared/errors/app-error.js';
import type { AnalyticsRepository } from '../repositories/analytics.repository.js';
import { createAnalyticsService } from '../services/analytics.service.js';
import type { AuthUserContext } from '../services/analytics.service.js';

const ADMIN: AuthUserContext = {
	userId: '0195a1b2-0000-7000-8000-000000000001',
	role: 'ADMIN',
};

const PASSENGER: AuthUserContext = {
	userId: '0195a1b2-0000-7000-8000-000000000002',
	role: 'PASSENGER',
};

const TRIP_ID = '0195a1b2-0000-7000-8000-000000000010';
const ROUTE_ID = '0195a1b2-0000-7000-8000-000000000020';
const TICKET_ID = '0195a1b2-0000-7000-8000-000000000030';

describe('analytics.service', () => {
	const mockRepository: AnalyticsRepository = {
		findTripOccupancy: vi.fn<AnalyticsRepository['findTripOccupancy']>(),
		findRefundsReport: vi.fn<AnalyticsRepository['findRefundsReport']>(),
		findPopularRoutes: vi.fn<AnalyticsRepository['findPopularRoutes']>(),
		findTicketsSummary: vi.fn<AnalyticsRepository['findTicketsSummary']>(),
		findPriceDeviations: vi.fn<AnalyticsRepository['findPriceDeviations']>(),
	};

	const service = createAnalyticsService(mockRepository);

	beforeEach(() => {
		vi.resetAllMocks();
	});

	it('throws UnauthorizedError when user is missing', async () => {
		await expect(
			service.getOccupancyReport(undefined, { minTickets: 0, limit: 20, offset: 0 }),
		).rejects.toThrow(UnauthorizedError);
	});

	it('throws ForbiddenError when user is PASSENGER instead of ADMIN', async () => {
		await expect(
			service.getOccupancyReport(PASSENGER, { minTickets: 0, limit: 20, offset: 0 }),
		).rejects.toThrow(ForbiddenError);
	});

	it('throws BadRequestError when fromDate is after toDate', async () => {
		await expect(
			service.getRefundsReport(ADMIN, {
				fromDate: '2026-12-20',
				toDate: '2026-12-10',
				limit: 20,
				offset: 0,
			}),
		).rejects.toThrow(BadRequestError);
	});

	it('returns 0% occupancy when totalSeats is 0 and calculates percentage accurately', async () => {
		vi.mocked(mockRepository.findTripOccupancy).mockResolvedValueOnce([
			{
				tripId: TRIP_ID,
				routeNumber: '705K',
				routeName: 'Київ — Львів',
				departureTime: '2026-12-20T10:00:00Z',
				totalSeats: 0,
				paidTickets: 0,
			},
			{
				tripId: TRIP_ID,
				routeNumber: '715K',
				routeName: 'Київ — Одеса',
				departureTime: '2026-12-21T10:00:00Z',
				totalSeats: 36,
				paidTickets: 18,
			},
		]);

		const result = await service.getOccupancyReport(ADMIN, {
			minTickets: 0,
			limit: 20,
			offset: 0,
		});

		expect(result.items[0]?.occupancyPercent).toBe(0);
		expect(result.items[1]?.occupancyPercent).toBe(50);
	});

	it('returns 0% refund rate when totalSoldTickets is 0 and rounds to 2 decimals', async () => {
		vi.mocked(mockRepository.findRefundsReport).mockResolvedValueOnce([
			{
				routeId: ROUTE_ID,
				routeNumber: '705K',
				routeName: 'Київ — Львів',
				totalSoldTickets: 0,
				refundCount: 1,
				totalRefundedKopecks: 10000,
				problemRank: 1,
			},
			{
				routeId: ROUTE_ID,
				routeNumber: '715K',
				routeName: 'Київ — Одеса',
				totalSoldTickets: 3,
				refundCount: 1,
				totalRefundedKopecks: 7000,
				problemRank: 2,
			},
		]);

		const result = await service.getRefundsReport(ADMIN, { limit: 20, offset: 0 });

		expect(result.items[0]?.refundRatePercent).toBe(0);
		expect(result.items[1]?.refundRatePercent).toBe(33.33);
	});

	it('returns popular routes ranking for ADMIN', async () => {
		const rows = [
			{
				routeId: ROUTE_ID,
				routeNumber: '705K',
				routeName: 'Київ — Львів',
				paidTickets: 120,
				revenueKopecks: 5400000,
				popularityRank: 1,
			},
		];
		vi.mocked(mockRepository.findPopularRoutes).mockResolvedValueOnce(rows);

		const result = await service.getPopularRoutesReport(ADMIN, { limit: 20, offset: 0 });

		expect(result).toEqual({ items: rows });
	});

	it('throws ForbiddenError when PASSENGER requests tickets summary or price deviations', async () => {
		await expect(service.getTicketsSummaryReport(PASSENGER, {})).rejects.toThrow(ForbiddenError);
		await expect(
			service.getPriceDeviationsReport(PASSENGER, { limit: 20, offset: 0 }),
		).rejects.toThrow(ForbiddenError);
	});

	it('throws BadRequestError when fromDate is after toDate in new reports', async () => {
		await expect(
			service.getTicketsSummaryReport(ADMIN, {
				fromDate: '2026-12-25',
				toDate: '2026-12-10',
			}),
		).rejects.toThrow(BadRequestError);

		await expect(
			service.getPriceDeviationsReport(ADMIN, {
				fromDate: '2026-12-25',
				toDate: '2026-12-10',
				limit: 20,
				offset: 0,
			}),
		).rejects.toThrow(BadRequestError);
	});

	it('returns tickets summary aggregated in kopecks for ADMIN', async () => {
		const summaryRows = [
			{
				ticketStatus: 'PAID' as const,
				count: 15,
				totalKopecks: 675000,
				avgKopecks: 45000,
				minKopecks: 30000,
				maxKopecks: 60000,
			},
			{
				ticketStatus: 'RETURNED' as const,
				count: 2,
				totalKopecks: 80000,
				avgKopecks: 40000,
				minKopecks: 40000,
				maxKopecks: 40000,
			},
		];
		vi.mocked(mockRepository.findTicketsSummary).mockResolvedValueOnce(summaryRows);

		const result = await service.getTicketsSummaryReport(ADMIN, {});

		expect(mockRepository.findTicketsSummary).toHaveBeenCalledWith({
			fromIso: '1970-01-01T00:00:00.000Z',
			toIso: '2100-01-01T00:00:00.000Z',
		});
		expect(result).toEqual({ items: summaryRows });
	});

	it('returns ticket price deviations with pagination for ADMIN', async () => {
		const deviationRows = [
			{
				ticketId: TICKET_ID,
				routeNumber: '043К',
				routeName: 'Київ — Львів',
				passengerLastname: 'Бондаренко',
				passengerName: 'Олег',
				fromStationName: 'Київ-Пасажирський',
				toStationName: 'Львів',
				ticketPriceKopecks: 55000,
				routeAvgPriceKopecks: 45000,
				diffFromRouteAvgKopecks: 10000,
			},
		];
		vi.mocked(mockRepository.findPriceDeviations).mockResolvedValueOnce(deviationRows);

		const result = await service.getPriceDeviationsReport(ADMIN, { limit: 10, offset: 5 });

		expect(mockRepository.findPriceDeviations).toHaveBeenCalledWith({
			fromIso: '1970-01-01T00:00:00.000Z',
			toIso: '2100-01-01T00:00:00.000Z',
			limit: 10,
			offset: 5,
		});
		expect(result).toEqual({ items: deviationRows });
	});
});