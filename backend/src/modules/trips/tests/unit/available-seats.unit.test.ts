import { beforeEach, describe, expect, it } from 'vitest';

import { BadRequestError, NotFoundError } from '../../../../shared/errors/app-error.js';
import { createTripsService, type TripsService } from '../../services/trips.service.js';
import {
	buildGetTripAvailableSeatsQuery,
	buildTripSeatRow,
	TEST_IDS,
} from '../fixtures/trips.fixtures.js';
import {
	createMockTripsRepository,
	type MockTripsRepository,
} from '../mocks/trips-repository.mock.js';

describe('use case: available seats map (getTripAvailableSeats)', () => {
	let repo: MockTripsRepository;
	let service: TripsService;

	beforeEach(() => {
		repo = createMockTripsRepository();
		service = createTripsService(repo);
	});

	describe('успішні сценарії', () => {
		it('повертає карту місць із розрахованою ціною та статусом доступності кожного місця', async () => {
			// Arrange
			const query = buildGetTripAvailableSeatsQuery();
			repo.findTripSeatsWithAvailability.mockResolvedValue([
				buildTripSeatRow({
					fromOrder: 1,
					toOrder: 3,
					baseSegmentPrice: 10000,
					multiplier: 150,
					seatId: TEST_IDS.seat1,
					seatNumber: 1,
					isAvailable: true,
				}),
				buildTripSeatRow({
					fromOrder: 1,
					toOrder: 3,
					baseSegmentPrice: 10000,
					multiplier: 150,
					seatId: TEST_IDS.seat2,
					seatNumber: 2,
					tierType: 'TOP',
					isAvailable: false,
				}),
			]);

			// Act
			const seats = await service.getTripAvailableSeats(TEST_IDS.trip1, query);

			// Assert
			expect(repo.findTripSeatsWithAvailability).toHaveBeenCalledTimes(1);
			expect(repo.findTripSeatsWithAvailability).toHaveBeenCalledWith(
				TEST_IDS.trip1,
				query.fromStationId,
				query.toStationId,
			);
			expect(seats).toHaveLength(2);
			// 10000 * 150 * 2 / 100 = 30000
			expect(seats[0]).toMatchObject({ seatNumber: 1, tierType: 'DOWN', isAvailable: true, price: 30000 });
			expect(seats[1]).toMatchObject({ seatNumber: 2, tierType: 'TOP', isAvailable: false, price: 30000 });
		});
	});

	describe('граничні випадки (вагони без шаблонів місць)', () => {
		it('відфільтровує вагон 1 без шаблонів місць, але зберігає місця вагона 2', async () => {
			// Arrange
			const query = buildGetTripAvailableSeatsQuery();
			repo.findTripSeatsWithAvailability.mockResolvedValue([
				// Вагон 1 не має шаблонів у seat_templates_list
				buildTripSeatRow({
					carriageId: TEST_IDS.carriageEmpty,
					carriageNumber: 1,
					seatId: null,
					seatNumber: null,
					tierType: null,
					isSide: null,
					isAvailable: null,
				}),
				// Вагон 2 має валідне місце
				buildTripSeatRow({
					carriageId: TEST_IDS.carriageCoupe,
					carriageNumber: 2,
					seatId: TEST_IDS.seat1,
					seatNumber: 5,
				}),
			]);

			// Act
			const seats = await service.getTripAvailableSeats(TEST_IDS.trip1, query);

			// Assert
			expect(seats).toHaveLength(1);
			expect(seats[0]).toMatchObject({
				carriageId: TEST_IDS.carriageCoupe,
				carriageNumber: 2,
				seatId: TEST_IDS.seat1,
				seatNumber: 5,
			});
		});

		it('не пропускає null-об’єкти у відповідь, якщо порожній вагон іде після заповненого', async () => {
			// Arrange
			const query = buildGetTripAvailableSeatsQuery();
			repo.findTripSeatsWithAvailability.mockResolvedValue([
				buildTripSeatRow({
					carriageId: TEST_IDS.carriageCoupe,
					carriageNumber: 1,
					seatId: TEST_IDS.seat1,
					seatNumber: 1,
				}),
				buildTripSeatRow({
					carriageId: TEST_IDS.carriageEmpty,
					carriageNumber: 2,
					seatId: null,
					seatNumber: null,
					tierType: null,
					isSide: null,
					isAvailable: null,
				}),
			]);

			// Act
			const seats = await service.getTripAvailableSeats(TEST_IDS.trip1, query);

			// Assert
			expect(seats).toHaveLength(1);
			expect(seats[0]?.seatId).toBe(TEST_IDS.seat1);
		});

		it('повертає порожній масив [], коли в жодного вагона рейсу немає шаблонів місць', async () => {
			// Arrange
			const query = buildGetTripAvailableSeatsQuery();
			repo.findTripSeatsWithAvailability.mockResolvedValue([
				buildTripSeatRow({
					seatId: null,
					seatNumber: null,
					tierType: null,
					isSide: null,
					isAvailable: null,
				}),
			]);

			// Act
			const seats = await service.getTripAvailableSeats(TEST_IDS.trip1, query);

			// Assert
			expect(seats).toEqual([]);
		});
	});

	describe('бізнес-винятки', () => {
		it('викидає BadRequestError і не звертається до БД при однакових станціях посадки та висадки', async () => {
			// Arrange
			const invalidQuery = buildGetTripAvailableSeatsQuery({
				fromStationId: TEST_IDS.stationKyiv,
				toStationId: TEST_IDS.stationKyiv,
			});

			// Act & Assert
			await expect(service.getTripAvailableSeats(TEST_IDS.trip1, invalidQuery)).rejects.toThrow(
				new BadRequestError('Departure and arrival stations must differ'),
			);
			expect(repo.findTripSeatsWithAvailability).not.toHaveBeenCalled();
		});

		it('викидає NotFoundError, якщо рейс не знайдено в базі даних', async () => {
			// Arrange
			const query = buildGetTripAvailableSeatsQuery();
			repo.findTripSeatsWithAvailability.mockResolvedValue([]);

			// Act & Assert
			await expect(service.getTripAvailableSeats(TEST_IDS.trip1, query)).rejects.toThrow(
				new NotFoundError('Trip not found'),
			);
		});

		it('викидає NotFoundError, якщо станція відправлення або прибуття не належить маршруту рейсу', async () => {
			// Arrange
			const query = buildGetTripAvailableSeatsQuery({
				toStationId: TEST_IDS.stationOutside,
			});
			repo.findTripSeatsWithAvailability.mockResolvedValue([
				buildTripSeatRow({ fromOrder: 1, toOrder: null }),
			]);

			// Act & Assert
			await expect(service.getTripAvailableSeats(TEST_IDS.trip1, query)).rejects.toThrow(
				new NotFoundError('Stations on this route not found'),
			);
		});

		it('викидає BadRequestError при зворотному напрямку поїздки (fromOrder >= toOrder)', async () => {
			// Arrange
			const reversedQuery = buildGetTripAvailableSeatsQuery({
				fromStationId: TEST_IDS.stationLviv,
				toStationId: TEST_IDS.stationKyiv,
			});
			repo.findTripSeatsWithAvailability.mockResolvedValue([
				buildTripSeatRow({ fromOrder: 3, toOrder: 1 }),
			]);

			// Act & Assert
			await expect(service.getTripAvailableSeats(TEST_IDS.trip1, reversedQuery)).rejects.toThrow(
				new BadRequestError('Invalid direction: departure stop must precede arrival stop'),
			);
		});
	});
});