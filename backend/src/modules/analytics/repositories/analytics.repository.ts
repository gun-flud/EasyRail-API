import { sql } from 'drizzle-orm';

import type { Database } from '../../../db/index.js';

export interface DateRangeFilter {
	fromIso: string;
	toIso: string;
	limit: number;
	offset: number;
}

export interface OccupancyFilter extends DateRangeFilter {
	minTickets: number;
}

export interface TicketsSummaryFilter {
	fromIso: string;
	toIso: string;
}

export interface OccupancyRawRow extends Record<string, unknown> {
	tripId: string;
	routeNumber: string;
	routeName: string;
	departureTime: string;
	totalSeats: number;
	paidTickets: number;
}

export interface RefundReportRawRow extends Record<string, unknown> {
	routeId: string;
	routeNumber: string;
	routeName: string;
	totalSoldTickets: number;
	refundCount: number;
	totalRefundedKopecks: number;
	problemRank: number;
}

export interface PopularRouteRawRow extends Record<string, unknown> {
	routeId: string;
	routeNumber: string;
	routeName: string;
	paidTickets: number;
	revenueKopecks: number;
	popularityRank: number;
}

export interface TicketsSummaryRawRow extends Record<string, unknown> {
	ticketStatus: 'HELD' | 'PAID' | 'RETURNED' | 'EXPIRED';
	count: number;
	totalKopecks: number;
	avgKopecks: number;
	minKopecks: number;
	maxKopecks: number;
}

export interface PriceDeviationRawRow extends Record<string, unknown> {
	ticketId: string;
	routeNumber: string;
	routeName: string;
	passengerLastname: string;
	passengerName: string;
	fromStationName: string;
	toStationName: string;
	ticketPriceKopecks: number;
	routeAvgPriceKopecks: number;
	diffFromRouteAvgKopecks: number;
}

export function createAnalyticsRepository(db: Database) {
	return {
		async findTripOccupancy(filter: OccupancyFilter): Promise<OccupancyRawRow[]> {
			const result = await db.execute<OccupancyRawRow>(sql`
				WITH route_capacity AS (
					SELECT
						c.route_id,
						COUNT(stl.seat_id)::int AS total_seats
					FROM carriages c
					INNER JOIN seat_templates_list stl ON stl.carriage_type_id = c.carriage_type_id
					GROUP BY c.route_id
				),
				trip_sales AS (
					SELECT
						t.trip_id,
						t.route_id,
						t.departure_time,
						COUNT(ts.ticket_id) FILTER (WHERE ts.ticket_status = 'PAID')::int AS paid_tickets
					FROM trips t
					LEFT JOIN ticket_segment ts ON ts.trip_id = t.trip_id
					WHERE t.departure_time >= ${filter.fromIso}::timestamptz
						AND t.departure_time <= ${filter.toIso}::timestamptz
					GROUP BY t.trip_id, t.route_id, t.departure_time
					HAVING COUNT(ts.ticket_id) FILTER (WHERE ts.ticket_status = 'PAID') >= ${filter.minTickets}
				)
				SELECT
					ts.trip_id AS "tripId",
					r.route_number AS "routeNumber",
					r.route_name AS "routeName",
					to_char(ts.departure_time AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') AS "departureTime",
					COALESCE(rc.total_seats, 0)::int AS "totalSeats",
					ts.paid_tickets AS "paidTickets"
				FROM trip_sales ts
				INNER JOIN routes r ON r.route_id = ts.route_id
				LEFT JOIN route_capacity rc ON rc.route_id = r.route_id
				ORDER BY ts.departure_time ASC
				LIMIT ${filter.limit}
				OFFSET ${filter.offset}
			`);

			return result.rows;
		},

		async findRefundsReport(filter: DateRangeFilter): Promise<RefundReportRawRow[]> {
			const result = await db.execute<RefundReportRawRow>(sql`
				WITH route_refund_stats AS (
					SELECT
						r.route_id,
						r.route_number,
						r.route_name,
						COUNT(ts.ticket_id) FILTER (WHERE ts.ticket_status IN ('PAID', 'RETURNED'))::int AS total_sold_tickets,
						COUNT(rf.refund_id)::int AS refund_count,
						COALESCE(SUM(rf.amount), 0)::int AS total_refunded_kopecks
					FROM routes r
					INNER JOIN trips t ON t.route_id = r.route_id
					INNER JOIN ticket_segment ts ON ts.trip_id = t.trip_id
					LEFT JOIN refunds rf ON rf.ticket_id = ts.ticket_id
					WHERE t.departure_time >= ${filter.fromIso}::timestamptz
						AND t.departure_time <= ${filter.toIso}::timestamptz
					GROUP BY r.route_id, r.route_number, r.route_name
					HAVING COUNT(rf.refund_id) > 0
				)
				SELECT
					route_id AS "routeId",
					route_number AS "routeNumber",
					route_name AS "routeName",
					total_sold_tickets AS "totalSoldTickets",
					refund_count AS "refundCount",
					total_refunded_kopecks AS "totalRefundedKopecks",
					DENSE_RANK() OVER (ORDER BY refund_count DESC, total_refunded_kopecks DESC)::int AS "problemRank"
				FROM route_refund_stats
				ORDER BY "problemRank" ASC, route_number ASC
				LIMIT ${filter.limit}
				OFFSET ${filter.offset}
			`);

			return result.rows;
		},

		async findPopularRoutes(filter: DateRangeFilter): Promise<PopularRouteRawRow[]> {
			const result = await db.execute<PopularRouteRawRow>(sql`
				WITH route_popularity AS (
					SELECT
						r.route_id,
						r.route_number,
						r.route_name,
						COUNT(ts.ticket_id) FILTER (WHERE ts.ticket_status = 'PAID')::int AS paid_tickets,
						COALESCE(SUM(ts.price) FILTER (WHERE ts.ticket_status = 'PAID'), 0)::int AS revenue_kopecks
					FROM routes r
					INNER JOIN trips t ON t.route_id = r.route_id
					LEFT JOIN ticket_segment ts ON ts.trip_id = t.trip_id
					WHERE t.departure_time >= ${filter.fromIso}::timestamptz
						AND t.departure_time <= ${filter.toIso}::timestamptz
					GROUP BY r.route_id, r.route_number, r.route_name
				)
				SELECT
					route_id AS "routeId",
					route_number AS "routeNumber",
					route_name AS "routeName",
					paid_tickets AS "paidTickets",
					revenue_kopecks AS "revenueKopecks",
					DENSE_RANK() OVER (ORDER BY paid_tickets DESC, revenue_kopecks DESC)::int AS "popularityRank"
				FROM route_popularity
				ORDER BY "popularityRank" ASC, route_number ASC
				LIMIT ${filter.limit}
				OFFSET ${filter.offset}
			`);

			return result.rows;
		},
		async findTicketsSummary(filter: TicketsSummaryFilter): Promise<TicketsSummaryRawRow[]> {
			const result = await db.execute<TicketsSummaryRawRow>(sql`
				SELECT
					ts.ticket_status AS "ticketStatus",
					COUNT(ts.ticket_id)::int AS "count",
					COALESCE(SUM(ts.price), 0)::int AS "totalKopecks",
					COALESCE(ROUND(AVG(ts.price)), 0)::int AS "avgKopecks",
					COALESCE(MIN(ts.price), 0)::int AS "minKopecks",
					COALESCE(MAX(ts.price), 0)::int AS "maxKopecks"
				FROM ticket_segment ts
				INNER JOIN trips t ON t.trip_id = ts.trip_id
				WHERE t.departure_time >= ${filter.fromIso}::timestamptz
					AND t.departure_time <= ${filter.toIso}::timestamptz
				GROUP BY ts.ticket_status
				ORDER BY "totalKopecks" DESC, ts.ticket_status ASC
			`);

			return result.rows;
		},

		async findPriceDeviations(filter: DateRangeFilter): Promise<PriceDeviationRawRow[]> {
			const result = await db.execute<PriceDeviationRawRow>(sql`
				SELECT
					ts.ticket_id AS "ticketId",
					r.route_number AS "routeNumber",
					r.route_name AS "routeName",
					snap.passenger_lastname AS "passengerLastname",
					snap.passenger_name AS "passengerName",
					snap.from_station_name AS "fromStationName",
					snap.to_station_name AS "toStationName",
					ts.price::int AS "ticketPriceKopecks",
					COALESCE(
						ROUND((
							SELECT AVG(ts_sub.price)
							FROM ticket_segment ts_sub
							INNER JOIN trips t_sub ON t_sub.trip_id = ts_sub.trip_id
							WHERE t_sub.route_id = r.route_id
						)),
						0
					)::int AS "routeAvgPriceKopecks",
					(
						ts.price - COALESCE(
							ROUND((
								SELECT AVG(ts_sub.price)
								FROM ticket_segment ts_sub
								INNER JOIN trips t_sub ON t_sub.trip_id = ts_sub.trip_id
								WHERE t_sub.route_id = r.route_id
							)),
							0
						)
					)::int AS "diffFromRouteAvgKopecks"
				FROM ticket_segment ts
				INNER JOIN trips t ON t.trip_id = ts.trip_id
				INNER JOIN routes r ON r.route_id = t.route_id
				INNER JOIN ticket_snapshot snap ON snap.ticket_id = ts.ticket_id
				WHERE t.departure_time >= ${filter.fromIso}::timestamptz
					AND t.departure_time <= ${filter.toIso}::timestamptz
				ORDER BY r.route_number ASC, ts.price DESC, ts.ticket_id ASC
				LIMIT ${filter.limit}
				OFFSET ${filter.offset}
			`);

			return result.rows;
		},
	};
}

export type AnalyticsRepository = ReturnType<typeof createAnalyticsRepository>;