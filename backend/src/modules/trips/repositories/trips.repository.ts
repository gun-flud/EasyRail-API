import { and, asc, eq, gt, or, sql } from 'drizzle-orm';
import type { SQLWrapper } from 'drizzle-orm';


import type { Database } from '../../../db/index.js';
import {
	carriages,
	carriageTypeList,
	orders,
	routes,
	seatTemplatesList,
	stations,
	stops,
	ticketSegment,
	trips,
} from '../../../db/schema.js';
import type { GetTripsQuery } from '../schemas/trips.schemas.js';

function withTripDelaySql(
	departureTime: SQLWrapper,
	delayMinutes: SQLWrapper,
	offsetMinutes?: SQLWrapper,
) {
	const totalMinutes = offsetMinutes
		? sql`${offsetMinutes} + ${delayMinutes}`
		: sql`${delayMinutes}`;

	return sql`${departureTime} + make_interval(mins => ${totalMinutes})`;
}

export interface MatchedTripRow extends Record<string, unknown> {
	tripId: string;
	routeNumber: string;
	routeName: string;
	trainType: 'INTERCITY' | 'REGIONAL' | 'PASSENGER' | 'FAST' | 'FIRM';
	baseSegmentPrice: number;
	delayMinutes: number;
	fromStation: string;
	toStation: string;
	segmentDeparture: string;
	segmentArrival: string;
	fromStopOrder: number;
	toStopOrder: number;
	carriageTypeId: string;
	carriageType: 'COUPE' | 'PLATZKART' | 'LUX' | 'SEAT';
	carriageTypePriceMultiplier: number;
	totalSeats: number;
	bookedSeatsCount: number;
}

async function findTripsByRoute(db: Database, query: GetTripsQuery): Promise<MatchedTripRow[]> {
	const dayStart = `${query.date}T00:00:00.000Z`;
	const dayEnd = `${query.date}T23:59:59.999Z`;

	const segmentDepartureSql = withTripDelaySql(
		sql`t.departure_time`,
		sql`t.delay_minutes`,
		sql`from_st.departure_offset_minutes`,
	);
	const segmentArrivalSql = withTripDelaySql(
		sql`t.departure_time`,
		sql`t.delay_minutes`,
		sql`to_st.arrival_offset_minutes`,
	);

	const result = await db.execute<MatchedTripRow>(
		sql`WITH matched_trips AS MATERIALIZED (
			SELECT
				t.trip_id AS "tripId",
				r.route_id AS "routeId",
				r.route_number AS "routeNumber",
				r.route_name AS "routeName",
				r.train_type AS "trainType",
				r.base_segment_price AS "baseSegmentPrice",
				t.delay_minutes AS "delayMinutes",
				from_s.station_name AS "fromStation",
				to_s.station_name AS "toStation",
				from_st.stop_order AS "fromStopOrder",
				to_st.stop_order AS "toStopOrder",
				(${segmentDepartureSql}) AS "segmentDeparture",
				(${segmentArrivalSql}) AS "segmentArrival"
			FROM routes r
			INNER JOIN trips t ON t.route_id = r.route_id
			INNER JOIN stops from_st ON from_st.route_id = r.route_id
			INNER JOIN stations from_s ON from_s.station_id = from_st.station_id
			INNER JOIN stops to_st ON to_st.route_id = r.route_id
			INNER JOIN stations to_s ON to_s.station_id = to_st.station_id
			WHERE r.route_status = 'ACTIVE'
				AND t.trip_status = 'SCHEDULED'
				AND from_s.station_id = ${query.fromStationId}
				AND to_s.station_id = ${query.toStationId}
				AND from_st.stop_order < to_st.stop_order
				AND t.departure_time <= ${dayEnd}::timestamptz
				AND (${segmentDepartureSql}) >= ${dayStart}::timestamptz
				AND (${segmentDepartureSql}) <= ${dayEnd}::timestamptz
		),

		route_carriages AS (
			SELECT
				c.route_id AS "routeId",
				c_type.carriage_type_id AS "carriageTypeId",
				c_type.carriage_type AS "carriageType",
				c_type.carriage_type_price_multiplier AS "carriageTypePriceMultiplier",
				COUNT(s_type.seat_id)::int AS "totalSeats"
			FROM (SELECT DISTINCT "routeId" FROM matched_trips) r
			INNER JOIN carriages c ON c.route_id = r."routeId"
			INNER JOIN carriage_type_list c_type ON c_type.carriage_type_id = c.carriage_type_id
			INNER JOIN seat_templates_list s_type ON s_type.carriage_type_id = c_type.carriage_type_id
			GROUP BY
				c.route_id,
				c_type.carriage_type_id,
				c_type.carriage_type,
				c_type.carriage_type_price_multiplier
		),

		count_occupied_seats AS (
			SELECT
				COUNT(DISTINCT (ticket.carriage_id, ticket.seat_id))::int AS "bookedSeatsCount",
				ctl.carriage_type AS "carriageType",
				trip."tripId"
			FROM matched_trips trip
			INNER JOIN ticket_segment ticket ON ticket.trip_id = trip."tripId"
			INNER JOIN orders o ON o.order_id = ticket.order_id
			INNER JOIN carriages c ON c.carriage_id = ticket.carriage_id
			INNER JOIN carriage_type_list ctl ON ctl.carriage_type_id = c.carriage_type_id
			WHERE trip."toStopOrder" > ticket.from_stop_order
				AND trip."fromStopOrder" < ticket.to_stop_order
				AND (
					ticket.ticket_status = 'PAID'
					OR (ticket.ticket_status = 'HELD' AND o.hold_expires_at > NOW())
				)
			GROUP BY ctl.carriage_type, trip."tripId"
		)
            
		SELECT
			trip."tripId",
			trip."routeNumber",
			trip."routeName",
			trip."trainType",
			trip."baseSegmentPrice",
			trip."delayMinutes",
			trip."fromStation",
			trip."toStation",
			trip."segmentDeparture",
			trip."segmentArrival",
			trip."fromStopOrder",
			trip."toStopOrder",
			route."carriageTypeId",
			route."carriageType",
			route."carriageTypePriceMultiplier",
			route."totalSeats",
			COALESCE(seat."bookedSeatsCount", 0)::int AS "bookedSeatsCount"
		FROM matched_trips trip
		INNER JOIN route_carriages route ON route."routeId" = trip."routeId"
		LEFT JOIN count_occupied_seats seat
			ON seat."tripId" = trip."tripId"
			AND seat."carriageType" = route."carriageType"
		ORDER BY trip."segmentDeparture" ASC
	`,
	);

	return result.rows;
}

export interface TripSeatRow extends Record<string, unknown> {
	fromOrder: number | null;
	toOrder: number | null;
	baseSegmentPrice: number;
	carriageId: string | null;
	carriageNumber: number | null;
	carriageType: (typeof carriageTypeList.$inferSelect)['carriageType'] | null;
	multiplier: number | null;
	seatId: string | null;
	seatNumber: number | null;
	tierType: (typeof seatTemplatesList.$inferSelect)['tierType'] | null;
	isSide: boolean | null;
	isAvailable: boolean | null;
}

async function findTripSeatsWithAvailability(
	db: Database,
	tripId: string,
	fromStationId: string,
	toStationId: string,
): Promise<TripSeatRow[]> {
	const result = await db.execute<TripSeatRow>(sql`
		WITH trip_context AS MATERIALIZED (
			SELECT
				t.trip_id AS "tripId",
				t.route_id AS "routeId",
				r.base_segment_price AS "baseSegmentPrice",
				s_from.stop_order AS "fromOrder",
				s_to.stop_order AS "toOrder"
			FROM trips t
			INNER JOIN routes r ON r.route_id = t.route_id
			LEFT JOIN stops s_from
				ON s_from.route_id = r.route_id
				AND s_from.station_id = ${fromStationId}
			LEFT JOIN stops s_to
				ON s_to.route_id = r.route_id
				AND s_to.station_id = ${toStationId}
			WHERE t.trip_id = ${tripId}
		)
		SELECT
			tc."fromOrder",
			tc."toOrder",
			tc."baseSegmentPrice",
			c.carriage_id AS "carriageId",
			c.carriage_number AS "carriageNumber",
			ctl.carriage_type AS "carriageType",
			ctl.carriage_type_price_multiplier AS "multiplier",
			stl.seat_id AS "seatId",
			stl.seat_number AS "seatNumber",
			stl.tier_type AS "tierType",
			stl.is_side AS "isSide",
			CASE
				WHEN stl.seat_id IS NULL THEN NULL
				ELSE NOT EXISTS (
					SELECT 1
					FROM ticket_segment ts
					INNER JOIN orders o ON o.order_id = ts.order_id
					WHERE ts.trip_id = tc."tripId"
						AND ts.carriage_id = c.carriage_id
						AND ts.seat_id = stl.seat_id
						AND tc."toOrder" > ts.from_stop_order
						AND tc."fromOrder" < ts.to_stop_order
						AND (
							ts.ticket_status = 'PAID'
							OR (ts.ticket_status = 'HELD' AND o.hold_expires_at > NOW())
						)
				)
			END AS "isAvailable"
		FROM trip_context tc
		LEFT JOIN carriages c
			ON c.route_id = tc."routeId"
			AND tc."fromOrder" IS NOT NULL
			AND tc."toOrder" IS NOT NULL
			AND tc."fromOrder" < tc."toOrder"
		LEFT JOIN carriage_type_list ctl ON ctl.carriage_type_id = c.carriage_type_id
		LEFT JOIN seat_templates_list stl ON stl.carriage_type_id = ctl.carriage_type_id
		ORDER BY c.carriage_number ASC, stl.seat_number ASC
	`);

	return result.rows;
}

async function findScheduleByTripId(db: Database, tripId: string) {
	return db
		.select({
			stopId: stops.stopId,
			stopOrder: stops.stopOrder,
			stationId: stations.stationId,
			stationName: stations.stationName,
			city: stations.city,
			arrivalOffsetMinutes: stops.arrivalOffsetMinutes,
			departureOffsetMinutes: stops.departureOffsetMinutes,
			tripDepartureTime: trips.departureTime,
		})
		.from(trips)
		.innerJoin(stops, eq(stops.routeId, trips.routeId))
		.innerJoin(stations, eq(stations.stationId, stops.stationId))
		.where(eq(trips.tripId, tripId))
		.orderBy(asc(stops.stopOrder));
}

async function findSeatTemplatesByTripId(db: Database, tripId: string) {
	return db
		.select({
			carriageId: carriages.carriageId,
			carriageNumber: carriages.carriageNumber,
			carriageType: carriageTypeList.carriageType,
			multiplier: carriageTypeList.carriageTypePriceMultiplier,
			baseSegmentPrice: routes.baseSegmentPrice,
			seatId: seatTemplatesList.seatId,
			seatNumber: seatTemplatesList.seatNumber,
			isSide: seatTemplatesList.isSide,
			tierType: seatTemplatesList.tierType,
		})
		.from(trips)
		.innerJoin(routes, eq(routes.routeId, trips.routeId))
		.innerJoin(carriages, eq(carriages.routeId, trips.routeId))
		.innerJoin(carriageTypeList, eq(carriageTypeList.carriageTypeId, carriages.carriageTypeId))
		.innerJoin(
			seatTemplatesList,
			eq(seatTemplatesList.carriageTypeId, carriageTypeList.carriageTypeId),
		)
		.where(eq(trips.tripId, tripId))
		.orderBy(asc(carriages.carriageNumber), asc(seatTemplatesList.seatNumber));
}

async function findActiveSegmentsByTripId(db: Database, tripId: string) {
	return db
		.select({
			carriageId: ticketSegment.carriageId,
			seatId: ticketSegment.seatId,
			fromStopOrder: ticketSegment.fromStopOrder,
			toStopOrder: ticketSegment.toStopOrder,
		})
		.from(ticketSegment)
		.innerJoin(orders, eq(orders.orderId, ticketSegment.orderId))
		.where(
			and(
				eq(ticketSegment.tripId, tripId),
				or(
					eq(ticketSegment.ticketStatus, 'PAID'),
					and(eq(ticketSegment.ticketStatus, 'HELD'), gt(orders.holdExpiresAt, sql`NOW()`)),
				),
			),
		);
}

async function findStopOrder(db: Database, tripId: string, stationId: string) {
	const [row] = await db
		.select({ stopOrder: stops.stopOrder })
		.from(trips)
		.innerJoin(stops, eq(stops.routeId, trips.routeId))
		.where(and(eq(trips.tripId, tripId), eq(stops.stationId, stationId)))
		.limit(1);

	return row?.stopOrder ?? null;
}

export function createTripsRepository(db: Database) {
	return {
		findTripsByRoute: (query: GetTripsQuery) => findTripsByRoute(db, query),
		findScheduleByTripId: (tripId: string) => findScheduleByTripId(db, tripId),
		findActiveSegmentsByTripId: (tripId: string) => findActiveSegmentsByTripId(db, tripId),
		findSeatTemplatesByTripId: (tripId: string) => findSeatTemplatesByTripId(db, tripId),
		findStopOrder: (tripId: string, stationId: string) => findStopOrder(db, tripId, stationId),
		findTripSeatsWithAvailability: (tripId: string, fromStationId: string, toStationId: string) =>
			findTripSeatsWithAvailability(db, tripId, fromStationId, toStationId),
	};
}

export type TripsRepository = ReturnType<typeof createTripsRepository>;
