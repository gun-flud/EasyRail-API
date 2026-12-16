import { beforeEach, describe, expect, it } from 'vitest';

import { BadRequestError } from '../../../../shared/errors/app-error.js';
import { createTripsService, type TripsService } from '../../services/trips.service.js';
import { buildGetTripsQuery, buildMatchedTripRow, TEST_IDS } from '../fixtures/trips.fixtures.js';
import {
	createMockTripsRepository,
	type MockTripsRepository,
} from '../mocks/trips-repository.mock.js';

describe('use case: search trips (getTrips)', () => {
	let repo: MockTripsRepository;
	let service: TripsService;

	beforeEach(() => {
		repo = createMockTripsRepository();
		service = createTripsService(repo);
	});

	describe('успішні сценарії', () => {
		it('збагачує знайдений рейс тривалістю поїздки (durationMinutes) та ціною (priceForSegment)', async () => {
			// Arrange
			const query = buildGetTripsQuery();
			const dbRow = buildMatchedTripRow({
				baseSegmentPrice: 15000,
				carriageTypePriceMultiplier: 120,
				fromStopOrder: 1,
				toStopOrder: 4, // 3 перегони
				segmentDeparture: '2026-12-20T08:00:00.000Z',
				segmentArrival: '2026-12-20T13:30:00.000Z',
			});
			repo.findTripsByRoute.mockResolvedValue([dbRow]);

			// Act
			const result = await service.getTrips(query);

			// Assert
			expect(repo.findTripsByRoute).toHaveBeenCalledTimes(1);
			expect(repo.findTripsByRoute).toHaveBeenCalledWith(query);
			expect(result).toHaveLength(1);
			expect(result[0]).toMatchObject({
				tripId: TEST_IDS.trip1,
				routeNumber: '743К',
				durationMinutes: 330,
				// 15000 * 120 * 3 / 100 = 54000
				priceForSegment: 54000,
			});
		});

		it('розраховує окрему ціну для кожного класу вагона в межах одного рейсу', async () => {
			// Arrange
			const query = buildGetTripsQuery();
			repo.findTripsByRoute.mockResolvedValue([
				buildMatchedTripRow({
					carriageTypeId: TEST_IDS.carriageTypePlatzkart,
					carriageType: 'PLATZKART',
					baseSegmentPrice: 10000,
					carriageTypePriceMultiplier: 100,
					fromStopOrder: 1,
					toStopOrder: 3, // 2 перегони
				}),
				buildMatchedTripRow({
					carriageTypeId: TEST_IDS.carriageTypeCoupe,
					carriageType: 'COUPE',
					baseSegmentPrice: 10000,
					carriageTypePriceMultiplier: 150,
					fromStopOrder: 1,
					toStopOrder: 3, // 2 перегони
				}),
			]);

			// Act
			const result = await service.getTrips(query);

			// Assert
			expect(result).toHaveLength(2);
			expect(result[0]).toMatchObject({ carriageType: 'PLATZKART', priceForSegment: 20000 });
			expect(result[1]).toMatchObject({ carriageType: 'COUPE', priceForSegment: 30000 });
		});

		it('коректно рахує тривалість для нічних рейсів із переходом через північ', async () => {
			// Arrange
			const query = buildGetTripsQuery();
			repo.findTripsByRoute.mockResolvedValue([
				buildMatchedTripRow({
					segmentDeparture: '2026-12-20T22:15:00.000Z',
					segmentArrival: '2026-12-21T06:45:00.000Z', // 8 год 30 хв = 510 хв
				}),
			]);

			// Act
			const result = await service.getTrips(query);

			// Assert
			expect(result[0]?.durationMinutes).toBe(510);
		});

		it('повертає порожній масив, якщо на обрану дату рейсів не знайдено', async () => {
			// Arrange
			const query = buildGetTripsQuery();
			repo.findTripsByRoute.mockResolvedValue([]);

			// Act
			const result = await service.getTrips(query);

			// Assert
			expect(result).toEqual([]);
			expect(repo.findTripsByRoute).toHaveBeenCalledWith(query);
		});
	});

	describe('бізнес-винятки', () => {
		it('викидає BadRequestError і не звертається до БД, якщо станції відправлення і прибуття збігаються', async () => {
			// Arrange
			const invalidQuery = buildGetTripsQuery({
				fromStationId: TEST_IDS.stationKyiv,
				toStationId: TEST_IDS.stationKyiv,
			});

			// Act & Assert
			await expect(service.getTrips(invalidQuery)).rejects.toThrow(
				new BadRequestError('Departure and arrival stations must differ'),
			);
			expect(repo.findTripsByRoute).not.toHaveBeenCalled();
		});
	});
});