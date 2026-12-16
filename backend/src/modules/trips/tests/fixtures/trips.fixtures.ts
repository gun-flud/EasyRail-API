import type {
	MatchedTripRow,
	TripsRepository,
	TripSeatRow,
} from '../../repositories/trips.repository.js';
import type { GetTripAvailableSeatsQuery, GetTripsQuery } from '../../schemas/trips.schemas.js';

export type ScheduleStopRow = Awaited<ReturnType<TripsRepository['findScheduleByTripId']>>[number];

export const TEST_IDS = {
	stationKyiv: '0193a5b0-0000-7000-8000-000000000001',
	stationVinnytsia: '0193a5b0-0000-7000-8000-000000000002',
	stationLviv: '0193a5b0-0000-7000-8000-000000000003',
	stationOutside: '0193a5b0-0000-7000-8000-000000000099',
	trip1: '0193a5b0-0000-7000-8000-000000000020',
	stop1: '0193a5b0-0000-7000-8000-000000000101',
	stop2: '0193a5b0-0000-7000-8000-000000000102',
	carriageTypePlatzkart: '0193a5b0-0000-7000-8000-000000000030',
	carriageTypeCoupe: '0193a5b0-0000-7000-8000-000000000031',
	carriageEmpty: '0193a5b0-0000-7000-8000-000000000041',
	carriageCoupe: '0193a5b0-0000-7000-8000-000000000042',
	seat1: '0193a5b0-0000-7000-8000-000000000051',
	seat2: '0193a5b0-0000-7000-8000-000000000052',
} as const;

export function buildGetTripsQuery(overrides: Partial<GetTripsQuery> = {}): GetTripsQuery {
	return {
		fromStationId: TEST_IDS.stationKyiv,
		toStationId: TEST_IDS.stationLviv,
		date: '2026-12-20',
		...overrides,
	};
}

export function buildMatchedTripRow(overrides: Partial<MatchedTripRow> = {}): MatchedTripRow {
	return {
		tripId: TEST_IDS.trip1,
		routeNumber: '743К',
		routeName: 'Київ — Львів',
		trainType: 'INTERCITY',
		baseSegmentPrice: 15000,
		delayMinutes: 0,
		fromStation: 'Київ-Пасажирський',
		toStation: 'Львів',
		segmentDeparture: '2026-12-20T08:00:00.000Z',
		segmentArrival: '2026-12-20T13:30:00.000Z',
		fromStopOrder: 1,
		toStopOrder: 4,
		carriageTypeId: TEST_IDS.carriageTypeCoupe,
		carriageType: 'COUPE',
		carriageTypePriceMultiplier: 120,
		totalSeats: 36,
		bookedSeatsCount: 10,
		...overrides,
	};
}

export function buildScheduleStopRow(overrides: Partial<ScheduleStopRow> = {}): ScheduleStopRow {
	return {
		stopId: TEST_IDS.stop1,
		stopOrder: 1,
		stationId: TEST_IDS.stationKyiv,
		stationName: 'Київ-Пасажирський',
		city: 'Київ',
		arrivalOffsetMinutes: 0,
		departureOffsetMinutes: 0,
		tripDepartureTime: '2026-12-20T08:00:00.000Z',
		...overrides,
	};
}

export function buildGetTripAvailableSeatsQuery(
	overrides: Partial<GetTripAvailableSeatsQuery> = {},
): GetTripAvailableSeatsQuery {
	return {
		fromStationId: TEST_IDS.stationKyiv,
		toStationId: TEST_IDS.stationLviv,
		...overrides,
	};
}

export function buildTripSeatRow(overrides: Partial<TripSeatRow> = {}): TripSeatRow {
	return {
		fromOrder: 1,
		toOrder: 3, // 2 перегони
		baseSegmentPrice: 10000,
		carriageId: TEST_IDS.carriageCoupe,
		carriageNumber: 2,
		carriageType: 'COUPE',
		multiplier: 150, // x1.50
		seatId: TEST_IDS.seat1,
		seatNumber: 1,
		tierType: 'DOWN',
		isSide: false,
		isAvailable: true,
		...overrides,
	};
}