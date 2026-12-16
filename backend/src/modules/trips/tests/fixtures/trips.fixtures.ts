import type { MatchedTripRow } from '../../repositories/trips.repository.js';
import type { GetTripsQuery } from '../../schemas/trips.schemas.js';

export const TEST_IDS = {
	stationKyiv: '0193a5b0-0000-7000-8000-000000000001',
	stationVinnytsia: '0193a5b0-0000-7000-8000-000000000002',
	stationLviv: '0193a5b0-0000-7000-8000-000000000003',
	stationOutside: '0193a5b0-0000-7000-8000-000000000099',
	trip1: '0193a5b0-0000-7000-8000-000000000020',
	carriageTypePlatzkart: '0193a5b0-0000-7000-8000-000000000030',
	carriageTypeCoupe: '0193a5b0-0000-7000-8000-000000000031',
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
		baseSegmentPrice: 15000, // 150 грн
		delayMinutes: 0,
		fromStation: 'Київ-Пасажирський',
		toStation: 'Львів',
		segmentDeparture: '2026-12-20T08:00:00.000Z',
		segmentArrival: '2026-12-20T13:30:00.000Z', // 330 хв у дорозі
		fromStopOrder: 1,
		toStopOrder: 4, // 3 перегони 
		carriageTypeId: TEST_IDS.carriageTypeCoupe,
		carriageType: 'COUPE',
		carriageTypePriceMultiplier: 120, 
		totalSeats: 36,
		bookedSeatsCount: 10,
		...overrides,
	};
}