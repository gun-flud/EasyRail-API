import { and, eq, inArray, sql } from 'drizzle-orm';

import type { Database } from '../../../db/index.js';
import {
	orders,
	passengers,
	stations,
	stops,
	ticketSegment,
	ticketSnapshot,
	trips,
} from '../../../db/schema.js';

type DbTransaction = Parameters<Parameters<Database['transaction']>[0]>[0];
type DbOrTx = Database | DbTransaction;

export interface TicketPaymentContext {
	ticketId: string;
	orderId: string;
	ownerUserId: string;
	passengerId: string;
	tripId: string;
	fromStopId: string;
	toStopId: string;
	ticketStatus: 'HELD' | 'PAID' | 'RETURNED' | 'EXPIRED';
	price: number;
	holdExpiresAt: Date | null;
	paymentTransactionId: string | null;
}

export interface FreezeSnapshotInput {
	ticketId: string;
	orderId: string;
	passengerId: string;
	tripId: string;
	fromStopId: string;
	toStopId: string;
	transactionId: string;
}

function createTxMethods(tx: DbOrTx) {
	return {
		async findTicketForPayment(ticketId: string): Promise<TicketPaymentContext | null> {
			const [ticket] = await tx
				.select({
					ticketId: ticketSegment.ticketId,
					orderId: ticketSegment.orderId,
					passengerId: ticketSegment.passengerId,
					tripId: ticketSegment.tripId,
					fromStopId: ticketSegment.fromStopId,
					toStopId: ticketSegment.toStopId,
					ticketStatus: ticketSegment.ticketStatus,
					price: ticketSegment.price,
				})
				.from(ticketSegment)
				.where(eq(ticketSegment.ticketId, ticketId))
				.for('update');

			if (!ticket) {
				return null;
			}

			const [order] = await tx
				.select({
					userId: orders.userId,
					holdExpiresAt: orders.holdExpiresAt,
					paymentTransactionId: orders.paymentTransactionId,
				})
				.from(orders)
				.where(eq(orders.orderId, ticket.orderId))
				.for('update');

			if (!order) {
				return null;
			}

			return {
				...ticket,
				ownerUserId: order.userId,
				holdExpiresAt: order.holdExpiresAt ? new Date(order.holdExpiresAt) : null,
				paymentTransactionId: order.paymentTransactionId,
			};
		},

		async hasProcessedTransaction(transactionId: string): Promise<boolean> {
			const [existing] = await tx
				.select({ orderId: orders.orderId })
				.from(orders)
				.where(eq(orders.paymentTransactionId, transactionId));

			return Boolean(existing);
		},

		async markTicketExpired(ticketId: string): Promise<void> {
			await tx
				.update(ticketSegment)
				.set({ ticketStatus: 'EXPIRED' })
				.where(and(eq(ticketSegment.ticketId, ticketId), eq(ticketSegment.ticketStatus, 'HELD')));
		},

		async markTicketPaidAndFreezeSnapshot(input: FreezeSnapshotInput): Promise<void> {
			await tx
				.update(orders)
				.set({
					paymentTransactionId: input.transactionId,
					paidAt: sql`NOW()`,
				})
				.where(eq(orders.orderId, input.orderId));

			await tx
				.update(ticketSegment)
				.set({ ticketStatus: 'PAID' })
				.where(
					and(eq(ticketSegment.ticketId, input.ticketId), eq(ticketSegment.ticketStatus, 'HELD')),
				);

			const [passenger] = await tx
				.select({
					passengerName: passengers.passengerName,
					passengerLastname: passengers.passengerLastname,
				})
				.from(passengers)
				.where(eq(passengers.passengerId, input.passengerId));

			const [trip] = await tx
				.select({
					departureTime: trips.departureTime,
					delayMinutes: trips.delayMinutes,
				})
				.from(trips)
				.where(eq(trips.tripId, input.tripId));

			const stopRows = await tx
				.select({
					stopId: stops.stopId,
					stationName: stations.stationName,
					arrivalOffsetMinutes: stops.arrivalOffsetMinutes,
					departureOffsetMinutes: stops.departureOffsetMinutes,
				})
				.from(stops)
				.innerJoin(stations, eq(stations.stationId, stops.stationId))
				.where(inArray(stops.stopId, [input.fromStopId, input.toStopId]));

			const fromStop = stopRows.find(stop => stop.stopId === input.fromStopId);
			const toStop = stopRows.find(stop => stop.stopId === input.toStopId);

			if (!passenger || !trip || !fromStop || !toStop) {
				throw new Error('Missing data to freeze ticket snapshot');
			}

			const baseMs = new Date(trip.departureTime).getTime() + trip.delayMinutes * 60_000;
			const departureTime = new Date(
				baseMs + fromStop.departureOffsetMinutes * 60_000,
			).toISOString();
			const arrivalTime = new Date(baseMs + toStop.arrivalOffsetMinutes * 60_000).toISOString();

			await tx
				.insert(ticketSnapshot)
				.values({
					ticketId: input.ticketId,
					passengerLastname: passenger.passengerLastname,
					passengerName: passenger.passengerName,
					fromStationName: fromStop.stationName,
					toStationName: toStop.stationName,
					departureTime,
					arrivalTime,
				})
				.onConflictDoNothing();
		},
	};
}

export type PaymentsTxRepository = ReturnType<typeof createTxMethods>;

export function createPaymentsRepository(db: Database) {
	return {
		withTransaction<T>(fn: (txRepo: PaymentsTxRepository) => Promise<T>): Promise<T> {
			return db.transaction(tx => fn(createTxMethods(tx)));
		},

		async updatePdfUrl(ticketId: string, pdfUrl: string): Promise<void> {
			await db
				.update(ticketSegment)
				.set({ pdfUrl })
				.where(eq(ticketSegment.ticketId, ticketId));
		},
	};
}

export type PaymentsRepository = ReturnType<typeof createPaymentsRepository>;