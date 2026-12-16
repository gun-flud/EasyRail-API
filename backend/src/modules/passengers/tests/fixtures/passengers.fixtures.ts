import type { Database } from '../../../../db/index.js';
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
	users,
} from '../../../../db/schema.js';

export const ownerId = '0195a1b2-0000-7000-8000-000000000001';
export const otherId = '0195a1b2-0000-7000-8000-000000000002';
export const adminId = '0195a1b2-0000-7000-8000-000000000003';

export const passenger = {
	passengerId: '0195a1b2-0000-7000-8000-000000000010',
	passengerName: 'Олена',
	passengerLastname: 'Шевченко',
};

export async function seedUsers(db: Database) {
	await db.insert(users).values([
		{
			userId: ownerId,
			userName: 'owner',
			email: 'owner@example.test',
			hashedPassword: 'test-only',
			userRole: 'PASSENGER',
		},
		{
			userId: otherId,
			userName: 'other',
			email: 'other@example.test',
			hashedPassword: 'test-only',
			userRole: 'PASSENGER',
		},
		{
			userId: adminId,
			userName: 'admin',
			email: 'admin@example.test',
			hashedPassword: 'test-only',
			userRole: 'ADMIN',
		},
	]);
}

// Викликаємо лише в тесті 409 після створення попутника.
export async function seedTicket(db: Database) {
	const kyiv = '0195a1b2-0000-7000-8000-000000000021';
	const lviv = '0195a1b2-0000-7000-8000-000000000022';
	const routeId = '0195a1b2-0000-7000-8000-000000000023';
	const fromStopId = '0195a1b2-0000-7000-8000-000000000024';
	const toStopId = '0195a1b2-0000-7000-8000-000000000025';
	const tripId = '0195a1b2-0000-7000-8000-000000000026';
	const carriageTypeId = '0195a1b2-0000-7000-8000-000000000027';
	const carriageId = '0195a1b2-0000-7000-8000-000000000028';
	const seatId = '0195a1b2-0000-7000-8000-000000000029';
	const orderId = '0195a1b2-0000-7000-8000-000000000030';

	await db.insert(stations).values([
		{ stationId: kyiv, stationName: 'Київ', city: 'Київ' },
		{ stationId: lviv, stationName: 'Львів', city: 'Львів' },
	]);
	await db.insert(routes).values({
		routeId,
		routeNumber: '043К',
		routeName: 'Київ — Львів',
		routeStatus: 'ACTIVE',
	});
	await db.insert(stops).values([
		{
			stopId: fromStopId,
			routeId,
			stationId: kyiv,
			stopOrder: 1,
			arrivalOffsetMinutes: 0,
			departureOffsetMinutes: 0,
		},
		{
			stopId: toStopId,
			routeId,
			stationId: lviv,
			stopOrder: 2,
			arrivalOffsetMinutes: 360,
			departureOffsetMinutes: 360,
		},
	]);
	await db.insert(trips).values({ tripId, routeId, departureTime: '2030-01-01T08:00:00Z' });
	await db.insert(carriageTypeList).values({ carriageTypeId, carriageType: 'COUPE' });
	await db.insert(carriages).values({ carriageId, routeId, carriageTypeId, carriageNumber: 1 });
	await db.insert(seatTemplatesList).values({
		seatId,
		carriageTypeId,
		seatNumber: 1,
		isSide: false,
	});
	await db.insert(orders).values({ orderId, userId: ownerId, paidAt: new Date().toISOString() });
	await db.insert(ticketSegment).values({
		orderId,
		passengerId: passenger.passengerId,
		tripId,
		carriageId,
		seatId,
		fromStopId,
		toStopId,
		fromStopOrder: 1,
		toStopOrder: 2,
		ticketStatus: 'PAID',
		price: 15000,
	});
}
