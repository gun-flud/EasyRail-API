import { BadRequestError, NotFoundError } from "../../../shared/errors/app-error.js";
import type { TripsRepository } from "../repositories/trips.repository.js";
import type { GetTripsQuery, GetTripAvailableSeatsQuery } from '../schemas/trips.schemas.js';

export function doIntervalsOverlap (
    aFrom: number, 
    aTo: number,
    bFrom: number,  
    bTo: number): 
    boolean {
        return Math.max(aFrom, bFrom) < Math.min(aTo, bTo);
}

export function calculatePrice(
    baseSegmentPrice: number,
    multiplier: number,
    fromStopOrder: number,
    toStopOrder: number
) {
    const segmentDuration = toStopOrder - fromStopOrder;
    return Math.round((baseSegmentPrice * multiplier * segmentDuration) / 100);
}

function durationMinutes(segmentArrival: string, segmentDeparture: string): number {
	return Math.round((new Date(segmentArrival).getTime() - new Date(segmentDeparture).getTime()) / 60_000);
}

async function getTrips ( repo: TripsRepository, query: GetTripsQuery) {
    if (query.fromStationId === query.toStationId) {
        throw new BadRequestError('Departure and arrival stations must differ');
    }

    const rows = await repo.findTripsByRoute(query);

    return rows.map((row) => ({
        ...row,
        durationMinutes: durationMinutes(row.segmentArrival, row.segmentDeparture),
        priceForSegment: calculatePrice(
            row.baseSegmentPrice, 
            row.carriageTypePriceMultiplier, 
            row.fromStopOrder,
            row.toStopOrder)
    }));
}

async function getTripSchedule(repo: TripsRepository, tripId: string) {
	const stopsList = await repo.findScheduleByTripId(tripId);
	if (stopsList.length === 0) {
		throw new NotFoundError('Trip not found');
	}
	return stopsList.map((s) => ({
		...s,
		stopDurationMinutes: s.departureOffsetMinutes - s.arrivalOffsetMinutes,
	}));
}

async function getTripAvailableSeats(repo: TripsRepository, tripId: string, query: GetTripAvailableSeatsQuery) {
	if (query.fromStationId === query.toStationId) {
		throw new BadRequestError('Departure and arrival stations must differ');
	}

	const rows = await repo.findTripSeatsWithAvailability(
		tripId,
		query.fromStationId,
		query.toStationId,
	);

	const firstRow = rows[0];
	if (!firstRow) {
		throw new NotFoundError('Trip not found');
	}
	if (firstRow.fromOrder === null || firstRow.toOrder === null) {
		throw new NotFoundError('Stations on this route not found');
	}
	if (firstRow.fromOrder >= firstRow.toOrder) {
		throw new BadRequestError('Invalid direction: departure stop must precede arrival stop');
	}

	// Рейс існує, зупинки валідні, але вагонів до маршруту ще не прив'язано
	if (!firstRow.seatId) {
		return [];
	}

    const fromStopOrder = firstRow.fromOrder;
	const toStopOrder = firstRow.toOrder;

	return rows.map((row) => ({
		carriageId: row.carriageId!,
		carriageNumber: row.carriageNumber!,
		carriageType: row.carriageType!,
		seatId: row.seatId!,
		seatNumber: row.seatNumber!,
		tierType: row.tierType!,
		isSide: row.isSide!,
		isAvailable: Boolean(row.isAvailable),
		price: calculatePrice(
            row.baseSegmentPrice, 
            row.multiplier!, 
            fromStopOrder,
            toStopOrder),
	}));
}

export function createTripsService(repo: TripsRepository) {
	return {
		getTrips: (query: GetTripsQuery) => getTrips(repo, query),
		getTripSchedule: (tripId: string) => getTripSchedule(repo, tripId),
		getTripAvailableSeats: (tripId: string, query: GetTripAvailableSeatsQuery) => getTripAvailableSeats(repo, tripId, query),
	};
}

export type TripsService = ReturnType<typeof createTripsService>;