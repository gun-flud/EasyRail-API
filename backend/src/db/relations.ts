import { relations } from 'drizzle-orm/relations';
import {
	users,
	ticketSegment,
	passengers,
	trips,
	carriages,
	seatTemplatesList,
	stations,
	carriageTypeList,
	routes,
	stops,
	refunds,
	systemLogs,
} from './schema.js';

export const ticketSegmentRelations = relations(ticketSegment, ({ one, many }) => ({
	user: one(users, {
		fields: [ticketSegment.userId],
		references: [users.userId],
	}),
	passenger: one(passengers, {
		fields: [ticketSegment.passengerId],
		references: [passengers.passengerId],
	}),
	trip: one(trips, {
		fields: [ticketSegment.tripId],
		references: [trips.tripId],
	}),
	carriage: one(carriages, {
		fields: [ticketSegment.carriageId],
		references: [carriages.carriageId],
	}),
	seatTemplatesList: one(seatTemplatesList, {
		fields: [ticketSegment.seatId],
		references: [seatTemplatesList.seatId],
	}),
	station_fromStationId: one(stations, {
		fields: [ticketSegment.fromStationId],
		references: [stations.stationId],
		relationName: 'ticketSegment_fromStationId_stations_stationId',
	}),
	station_toStationId: one(stations, {
		fields: [ticketSegment.toStationId],
		references: [stations.stationId],
		relationName: 'ticketSegment_toStationId_stations_stationId',
	}),
	refunds: many(refunds),
}));

export const usersRelations = relations(users, ({ many }) => ({
	ticketSegments: many(ticketSegment),
	passengers: many(passengers),
	systemLogs: many(systemLogs),
}));

export const passengersRelations = relations(passengers, ({ one, many }) => ({
	ticketSegments: many(ticketSegment),
	user: one(users, {
		fields: [passengers.userId],
		references: [users.userId],
	}),
}));

export const tripsRelations = relations(trips, ({ one, many }) => ({
	ticketSegments: many(ticketSegment),
	route: one(routes, {
		fields: [trips.routeId],
		references: [routes.routeId],
	}),
}));

export const carriagesRelations = relations(carriages, ({ one, many }) => ({
	ticketSegments: many(ticketSegment),
	carriageTypeList: one(carriageTypeList, {
		fields: [carriages.carriageTypeId],
		references: [carriageTypeList.carriageTypeId],
	}),
	route: one(routes, {
		fields: [carriages.routeId],
		references: [routes.routeId],
	}),
}));

export const seatTemplatesListRelations = relations(seatTemplatesList, ({ one, many }) => ({
	ticketSegments: many(ticketSegment),
	carriageTypeList: one(carriageTypeList, {
		fields: [seatTemplatesList.carriageTypeId],
		references: [carriageTypeList.carriageTypeId],
	}),
}));

export const stationsRelations = relations(stations, ({ many }) => ({
	ticketSegments_fromStationId: many(ticketSegment, {
		relationName: 'ticketSegment_fromStationId_stations_stationId',
	}),
	ticketSegments_toStationId: many(ticketSegment, {
		relationName: 'ticketSegment_toStationId_stations_stationId',
	}),
	stops: many(stops),
}));

export const carriageTypeListRelations = relations(carriageTypeList, ({ many }) => ({
	carriages: many(carriages),
	seatTemplatesLists: many(seatTemplatesList),
}));

export const routesRelations = relations(routes, ({ many }) => ({
	carriages: many(carriages),
	stops: many(stops),
	trips: many(trips),
}));

export const stopsRelations = relations(stops, ({ one }) => ({
	route: one(routes, {
		fields: [stops.routeId],
		references: [routes.routeId],
	}),
	station: one(stations, {
		fields: [stops.stationId],
		references: [stations.stationId],
	}),
}));

export const refundsRelations = relations(refunds, ({ one }) => ({
	ticketSegment: one(ticketSegment, {
		fields: [refunds.ticketId],
		references: [ticketSegment.ticketId],
	}),
}));

export const systemLogsRelations = relations(systemLogs, ({ one }) => ({
	user: one(users, {
		fields: [systemLogs.userId],
		references: [users.userId],
	}),
}));
