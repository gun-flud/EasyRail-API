import { BadRequestError, NotFoundError } from "../../../shared/errors/app-error.js";
import type { TripsRepository } from "../repositories/trips.repository.js";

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

async function searchTrips ( repo: TripsRepository, query: SearchTripsQuery) {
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

    async function getSchedule(repo: TripsRepository, tripId: string) {
	const stopsList = await repo.findScheduleByTripId(tripId);
	if (stopsList.length === 0) {
		throw new NotFoundError('Trip not found');
	}
	return stopsList.map((s) => ({
		...s,
		stopDurationMinutes: s.departureOffsetMinutes - s.arrivalOffsetMinutes,
	}));
}

async function getAvailableSeats(repo: TripsRepository, tripId: string, query: TripSeatsQuery) {
	if (query.fromStationId === query.toStationId) {
		throw new BadRequestError('Departure and arrival stations must differ');
	}

	const [fromOrder, toOrder] = await Promise.all([
		repo.findStopOrder(tripId, query.fromStationId),
		repo.findStopOrder(tripId, query.toStationId),
	]);

	if (fromOrder === null || toOrder === null) {
		throw new NotFoundError('Trip or stations on this route not found');
	}
	if (fromOrder >= toOrder) {
		throw new BadRequestError('Invalid direction: departure stop must precede arrival stop');
	}

	const [templates, activeSegments] = await Promise.all([
		repo.findSeatTemplatesByTripId(tripId),
		repo.findActiveSegmentsByTripId(tripId),
	]);

	return templates.map((seat) => {
		const isOccupied = activeSegments.some(
			(seg) =>
				seg.carriageId === seat.carriageId &&
				seg.seatId === seat.seatId &&
				doIntervalsOverlap(fromOrder, toOrder, seg.fromStopOrder, seg.toStopOrder),
		);

		return {
			carriageId: seat.carriageId,
			carriageNumber: seat.carriageNumber,
			carriageType: seat.carriageType,
			seatId: seat.seatId,
			seatNumber: seat.seatNumber,
			tierType: seat.tierType,
			isSide: seat.isSide,
			isAvailable: !isOccupied,
			price: calculatePrice(seat.baseSegmentPrice, seat.multiplier, fromOrder, toOrder),
		};
	});
}

export function createTripsService(repo: TripsRepository) {
	return {
		searchTrips: (query: SearchTripsQuery) => searchTrips(repo, query),
		getSchedule: (tripId: string) => getSchedule(repo, tripId),
		getAvailableSeats: (tripId: string, query: TripSeatsQuery) => getAvailableSeats(repo, tripId, query),
	};
}

export type TripsService = ReturnType<typeof createTripsService>;