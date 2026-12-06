import {
	pgTable,
	foreignKey,
	unique,
	check,
	uuid,
	integer,
	timestamp,
	text,
	varchar,
	index,
	boolean,
	jsonb,
	pgEnum,
} from 'drizzle-orm/pg-core';
import { sql } from 'drizzle-orm';

export const carriageType = pgEnum('carriage_type', ['COUPE', 'PLATZKART', 'LUX', 'SEAT']);
export const refundStatus = pgEnum('refund_status', ['PENDING', 'COMPLETED', 'REJECTED']);
export const routeStatus = pgEnum('route_status', ['ACTIVE', 'INACTIVE']);
export const scheduleRule = pgEnum('schedule_rule', [
	'MONDAY',
	'TUESDAY',
	'WEDNESDAY',
	'THURSDAY',
	'FRIDAY',
	'SATURDAY',
	'SUNDAY',
	'DAILY',
	'WEEKDAYS',
	'WEEKENDS',
]);
export const ticketStatus = pgEnum('ticket_status', ['HELD', 'PAID', 'RETURNED', 'EXPIRED']);
export const tierType = pgEnum('tier_type', ['TOP', 'DOWN', 'SEAT']);
export const trainType = pgEnum('train_type', [
	'INTERCITY',
	'REGIONAL',
	'PASSENGER',
	'FAST',
	'FIRM',
]);
export const tripStatus = pgEnum('trip_status', [
	'SCHEDULED',
	'DEPARTED',
	'CANCELLED',
	'COMPLETED',
]);
export const userRole = pgEnum('user_role', ['PASSENGER', 'ADMIN', 'CONDUCTOR']);

export const ticketSegment = pgTable(
	'ticket_segment',
	{
		ticketId: uuid('ticket_id')
			.default(sql`uuidv7()`)
			.primaryKey()
			.notNull(),
		userId: uuid('user_id').notNull(),
		passengerId: uuid('passenger_id').notNull(),
		tripId: uuid('trip_id').notNull(),
		seatId: uuid('seat_id').notNull(),
		carriageId: uuid('carriage_id').notNull(),
		fromStationId: uuid('from_station_id').notNull(),
		toStationId: uuid('to_station_id').notNull(),
		fromStopOrder: integer('from_stop_order').notNull(),
		toStopOrder: integer('to_stop_order').notNull(),
		ticketStatus: ticketStatus('ticket_status').default('HELD').notNull(),
		createdAt: timestamp('created_at', { withTimezone: true, mode: 'string' })
			.defaultNow()
			.notNull(),
		holdExpiresAt: timestamp('hold_expires_at', { withTimezone: true, mode: 'string' }).default(
			sql`(now() + '00:10:00'::interval)`,
		),
		paidAt: timestamp('paid_at', { withTimezone: true, mode: 'string' }),
		cancelledAt: timestamp('cancelled_at', { withTimezone: true, mode: 'string' }),
		price: integer().notNull(),
		paymentTransactionId: text('payment_transaction_id'),
		pdfUrl: text('pdf_url'),
		passengerLastname: varchar('passenger_lastname', { length: 50 }).notNull(),
		passengerName: varchar('passenger_name', { length: 50 }).notNull(),
		fromStationName: varchar('from_station_name', { length: 100 }).notNull(),
		toStationName: varchar('to_station_name', { length: 100 }).notNull(),
		departureTime: timestamp('departure_time', { withTimezone: true, mode: 'string' }).notNull(),
		arrivalTime: timestamp('arrival_time', { withTimezone: true, mode: 'string' }).notNull(),
		boardedAt: timestamp('boarded_at', { withTimezone: true, mode: 'string' }),
	},
	table => [
		foreignKey({
			columns: [table.userId],
			foreignColumns: [users.userId],
			name: 'ticket_segment_user_id_fkey',
		}).onDelete('restrict'),
		foreignKey({
			columns: [table.passengerId],
			foreignColumns: [passengers.passengerId],
			name: 'ticket_segment_passenger_id_fkey',
		}).onDelete('restrict'),
		foreignKey({
			columns: [table.tripId],
			foreignColumns: [trips.tripId],
			name: 'ticket_segment_trip_id_fkey',
		}).onDelete('restrict'),
		foreignKey({
			columns: [table.carriageId],
			foreignColumns: [carriages.carriageId],
			name: 'ticket_segment_carriage_id_fkey',
		}).onDelete('restrict'),
		foreignKey({
			columns: [table.seatId],
			foreignColumns: [seatTemplatesList.seatId],
			name: 'ticket_segment_seat_id_fkey',
		}).onDelete('restrict'),
		foreignKey({
			columns: [table.fromStationId],
			foreignColumns: [stations.stationId],
			name: 'ticket_segment_from_station_id_fkey',
		}).onDelete('restrict'),
		foreignKey({
			columns: [table.toStationId],
			foreignColumns: [stations.stationId],
			name: 'ticket_segment_to_station_id_fkey',
		}).onDelete('restrict'),
		unique('ticket_segment_payment_transaction_id_key').on(table.paymentTransactionId),
		check('ticket_segment_price_check', sql`price > 0`),
		check('chk_ticket_stop_order', sql`from_stop_order < to_stop_order`),
		check('chk_ticket_times', sql`arrival_time > departure_time`),
		check('chk_ticket_stations', sql`from_station_id <> to_station_id`),
	],
);

export const users = pgTable(
	'users',
	{
		userId: uuid('user_id')
			.default(sql`uuidv7()`)
			.primaryKey()
			.notNull(),
		userName: varchar('user_name', { length: 50 }).notNull(),
		hashedPassword: varchar('hashed_password', { length: 400 }).notNull(),
		email: varchar({ length: 100 }).notNull(),
		userRole: userRole('user_role').default('PASSENGER').notNull(),
	},
	table => [unique('users_email_key').on(table.email)],
);

export const passengers = pgTable(
	'passengers',
	{
		passengerId: uuid('passenger_id')
			.default(sql`uuidv7()`)
			.primaryKey()
			.notNull(),
		userId: uuid('user_id').notNull(),
		passengerLastname: varchar('passenger_lastname', { length: 50 }).notNull(),
		passengerName: varchar('passenger_name', { length: 50 }).notNull(),
	},
	table => [
		index('idx_passengers_user_id').using('btree', table.userId.asc().nullsLast().op('uuid_ops')),
		foreignKey({
			columns: [table.userId],
			foreignColumns: [users.userId],
			name: 'passengers_user_id_fkey',
		}).onDelete('cascade'),
	],
);

export const carriageTypeList = pgTable(
	'carriage_type_list',
	{
		carriageTypeId: uuid('carriage_type_id')
			.default(sql`uuidv7()`)
			.primaryKey()
			.notNull(),
		carriageType: carriageType('carriage_type').notNull(),
		carriageTypePriceMultiplier: integer('carriage_type_price_multiplier').default(100).notNull(),
		numberOfSeats: integer('number_of_seats').notNull(),
	},
	table => [
		unique('carriage_type_list_carriage_type_key').on(table.carriageType),
		check(
			'carriage_type_list_carriage_type_price_multiplier_check',
			sql`carriage_type_price_multiplier > 0`,
		),
		check('carriage_type_list_number_of_seats_check', sql`number_of_seats > 0`),
	],
);

export const carriages = pgTable(
	'carriages',
	{
		carriageId: uuid('carriage_id')
			.default(sql`uuidv7()`)
			.primaryKey()
			.notNull(),
		carriageTypeId: uuid('carriage_type_id').notNull(),
		routeId: uuid('route_id').notNull(),
		carriageNumber: integer('carriage_number').notNull(),
	},
	table => [
		foreignKey({
			columns: [table.carriageTypeId],
			foreignColumns: [carriageTypeList.carriageTypeId],
			name: 'carriages_carriage_type_id_fkey',
		}).onDelete('restrict'),
		foreignKey({
			columns: [table.routeId],
			foreignColumns: [routes.routeId],
			name: 'carriages_route_id_fkey',
		}).onDelete('cascade'),
		unique('uq_carriages_route_number').on(table.routeId, table.carriageNumber),
		check('carriages_carriage_number_check', sql`carriage_number > 0`),
	],
);

export const routes = pgTable(
	'routes',
	{
		routeId: uuid('route_id')
			.default(sql`uuidv7()`)
			.primaryKey()
			.notNull(),
		routeName: varchar('route_name', { length: 100 }).notNull(),
		baseSegmentPrice: integer('base_segment_price').default(50).notNull(),
		routeNumber: varchar('route_number', { length: 10 }).notNull(),
		routeStatus: routeStatus('route_status').default('INACTIVE').notNull(),
		scheduleRule: scheduleRule('schedule_rule').notNull(),
		trainType: trainType('train_type').default('INTERCITY').notNull(),
	},
	table => [
		unique('routes_route_number_key').on(table.routeNumber),
		check('routes_base_segment_price_check', sql`base_segment_price > 0`),
	],
);

export const stops = pgTable(
	'stops',
	{
		stopId: uuid('stop_id')
			.default(sql`uuidv7()`)
			.primaryKey()
			.notNull(),
		routeId: uuid('route_id').notNull(),
		stationId: uuid('station_id').notNull(),
		arrivalOffsetMinutes: integer('arrival_offset_minutes').notNull(),
		departureOffsetMinutes: integer('departure_offset_minutes').notNull(),
		stopOrder: integer('stop_order').notNull(),
	},
	table => [
		foreignKey({
			columns: [table.routeId],
			foreignColumns: [routes.routeId],
			name: 'stops_route_id_fkey',
		}).onDelete('cascade'),
		foreignKey({
			columns: [table.stationId],
			foreignColumns: [stations.stationId],
			name: 'stops_station_id_fkey',
		}).onDelete('restrict'),
		unique('uq_stops_route_order').on(table.stopOrder, table.routeId),
		unique('uq_stops_route_station').on(table.stationId, table.routeId),
		check('stops_arrival_offset_minutes_check', sql`arrival_offset_minutes >= 0`),
		check('stops_stop_order_check', sql`stop_order > 0`),
		check('chk_stops_offsets', sql`departure_offset_minutes >= arrival_offset_minutes`),
	],
);

export const seatTemplatesList = pgTable(
	'seat_templates_list',
	{
		seatId: uuid('seat_id')
			.default(sql`uuidv7()`)
			.primaryKey()
			.notNull(),
		carriageTypeId: uuid('carriage_type_id').notNull(),
		seatNumber: integer('seat_number').notNull(),
		isSide: boolean('is_side').notNull(),
		tierType: tierType('tier_type').default('DOWN').notNull(),
	},
	table => [
		foreignKey({
			columns: [table.carriageTypeId],
			foreignColumns: [carriageTypeList.carriageTypeId],
			name: 'seat_templates_list_carriage_type_id_fkey',
		}).onDelete('cascade'),
		unique('uq_seat_templates_type_number').on(table.seatNumber, table.carriageTypeId),
		check('seat_templates_list_seat_number_check', sql`seat_number > 0`),
	],
);

export const stations = pgTable(
	'stations',
	{
		stationId: uuid('station_id')
			.default(sql`uuidv7()`)
			.primaryKey()
			.notNull(),
		stationName: varchar('station_name', { length: 100 }).notNull(),
		city: varchar({ length: 50 }).notNull(),
	},
	table => [unique('uq_stations_name_city').on(table.stationName, table.city)],
);

export const trips = pgTable(
	'trips',
	{
		tripId: uuid('trip_id')
			.default(sql`uuidv7()`)
			.primaryKey()
			.notNull(),
		routeId: uuid('route_id').notNull(),
		departureTime: timestamp('departure_time', { withTimezone: true, mode: 'string' }).notNull(),
		tripStatus: tripStatus('trip_status').default('SCHEDULED').notNull(),
		delayMinutes: integer('delay_minutes').default(0).notNull(),
	},
	table => [
		foreignKey({
			columns: [table.routeId],
			foreignColumns: [routes.routeId],
			name: 'trips_route_id_fkey',
		}).onDelete('restrict'),
		unique('uq_trips_route_departure').on(table.routeId, table.departureTime),
		check('trips_delay_minutes_check', sql`delay_minutes >= 0`),
	],
);

export const refunds = pgTable(
	'refunds',
	{
		refundId: uuid('refund_id')
			.default(sql`uuidv7()`)
			.primaryKey()
			.notNull(),
		ticketId: uuid('ticket_id').notNull(),
		amount: integer().notNull(),
		reason: varchar({ length: 255 }),
		refundStatus: refundStatus('refund_status').default('COMPLETED').notNull(),
		createdAt: timestamp('created_at', { withTimezone: true, mode: 'string' })
			.defaultNow()
			.notNull(),
	},
	table => [
		foreignKey({
			columns: [table.ticketId],
			foreignColumns: [ticketSegment.ticketId],
			name: 'refunds_ticket_id_fkey',
		}).onDelete('restrict'),
		unique('refunds_ticket_id_key').on(table.ticketId),
		check('refunds_amount_check', sql`amount >= 0`),
	],
);

export const systemLogs = pgTable(
	'system_logs',
	{
		logId: uuid('log_id')
			.default(sql`uuidv7()`)
			.primaryKey()
			.notNull(),
		userId: uuid('user_id'),
		action: varchar({ length: 100 }).notNull(),
		metadata: jsonb().default({}).notNull(),
		createdAt: timestamp('created_at', { withTimezone: true, mode: 'string' })
			.defaultNow()
			.notNull(),
	},
	table => [
		index('idx_system_logs_user_id_created_at').using(
			'btree',
			table.userId.asc().nullsLast().op('timestamptz_ops'),
			table.createdAt.desc().nullsFirst().op('timestamptz_ops'),
		),
		foreignKey({
			columns: [table.userId],
			foreignColumns: [users.userId],
			name: 'system_logs_user_id_fkey',
		}).onDelete('set null'),
		check('system_logs_action_check', sql`length(TRIM(BOTH FROM action)) > 0`),
	],
);
