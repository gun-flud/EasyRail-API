import { and, eq, sql } from 'drizzle-orm';

import type { Database } from '../../../db/index.js';
import { orders, refunds, stops, ticketSegment, ticketSnapshot, trips } from '../../../db/schema.js';
import type { RefundDto } from '../schemas/refunds.schemas.js';

export type DbTransaction = Parameters<Parameters<Database['transaction']>[0]>[0];
type DbOrTx = Database | DbTransaction;

export interface TicketRefundContext {
	ticketId: string;
	ownerUserId: string;
	ticketStatus: 'HELD' | 'PAID' | 'RETURNED' | 'EXPIRED';
	price: number;
	departureTime: Date;
}

function createTxMethods(tx: DbOrTx) {
	return {
		async findTicketForRefund(ticketId: string): Promise<TicketRefundContext | null> {
			const [lockedTicket] = await tx
				.select({
					ticketId: ticketSegment.ticketId,
					orderId: ticketSegment.orderId,
					tripId: ticketSegment.tripId,
					fromStopId: ticketSegment.fromStopId,
					ticketStatus: ticketSegment.ticketStatus,
					price: ticketSegment.price,
				})
				.from(ticketSegment)
				.where(eq(ticketSegment.ticketId, ticketId))
				.for('update');

			if (!lockedTicket) {
				return null;
			}

			const [meta] = await tx
				.select({
					ownerUserId: orders.userId,
					snapshotDepartureTime: ticketSnapshot.departureTime,
					tripDepartureTime: trips.departureTime,
					delayMinutes: trips.delayMinutes,
					departureOffsetMinutes: stops.departureOffsetMinutes,
				})
				.from(orders)
				.innerJoin(trips, eq(trips.tripId, lockedTicket.tripId))
				.innerJoin(stops, eq(stops.stopId, lockedTicket.fromStopId))
				.leftJoin(ticketSnapshot, eq(ticketSnapshot.ticketId, lockedTicket.ticketId))
				.where(eq(orders.orderId, lockedTicket.orderId));

			if (!meta) {
				return null;
			}

			const departureTime = meta.snapshotDepartureTime
				? new Date(meta.snapshotDepartureTime)
				: new Date(
						new Date(meta.tripDepartureTime).getTime() +
							(meta.departureOffsetMinutes + meta.delayMinutes) * 60_000,
					);

			return {
				ticketId: lockedTicket.ticketId,
				ownerUserId: meta.ownerUserId,
				ticketStatus: lockedTicket.ticketStatus,
				price: lockedTicket.price,
				departureTime,
			};
		},

		async markTicketReturned(ticketId: string): Promise<boolean> {
			const [updated] = await tx
				.update(ticketSegment)
				.set({
					ticketStatus: 'RETURNED',
					cancelledAt: sql`NOW()`,
				})
				.where(and(eq(ticketSegment.ticketId, ticketId), eq(ticketSegment.ticketStatus, 'PAID')))
				.returning({ ticketId: ticketSegment.ticketId });

			return Boolean(updated);
		},

		async createRefund(input: {
			ticketId: string;
			amount: number;
			reason: string | null;
		}): Promise<RefundDto> {
			const [created] = await tx
				.insert(refunds)
				.values({
					ticketId: input.ticketId,
					amount: input.amount,
					reason: input.reason,
					refundStatus: 'COMPLETED',
				})
				.returning({
					refundId: refunds.refundId,
					ticketId: refunds.ticketId,
					amount: refunds.amount,
					reason: refunds.reason,
					refundStatus: refunds.refundStatus,
					createdAt: refunds.createdAt,
				});

			if (!created) {
				throw new Error('Failed to create refund');
			}

			return created;
		},
	};
}

export type RefundsTxRepository = ReturnType<typeof createTxMethods>;

export function createRefundsRepository(db: Database) {
	return {
		withTransaction<T>(fn: (txRepo: RefundsTxRepository) => Promise<T>): Promise<T> {
			return db.transaction(tx => fn(createTxMethods(tx)));
		},
	};
}

export type RefundsRepository = ReturnType<typeof createRefundsRepository>;