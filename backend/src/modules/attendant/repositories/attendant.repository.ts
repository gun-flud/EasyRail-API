import { and, eq, isNull, sql } from 'drizzle-orm';
import type { Database } from '../../../db/index.js';
import {
	carriages,
	seatTemplatesList,
	ticketSegment,
	ticketSnapshot,
} from '../../../db/schema.js';

export interface TicketVerificationRecord {
	ticketId: string;
	tripId: string;
	ticketStatus: 'HELD' | 'PAID' | 'RETURNED' | 'EXPIRED';
	boardedAt: string | null;
	passengerName: string | null;
	passengerLastname: string | null;
	fromStationName: string | null;
	toStationName: string | null;
	carriageNumber: number | null;
	seatNumber: number | null;
}

function normalizeTimestamp(value: unknown): string | null {
	if (value === null || value === undefined) {
		return null;
	}
	return value instanceof Date ? value.toISOString() : String(value);
}

export function createAttendantRepository(db: Database) {
	return {
		async findTicketById(ticketId: string): Promise<TicketVerificationRecord | null> {
			const [row] = await db
				.select({
					ticketId: ticketSegment.ticketId,
					tripId: ticketSegment.tripId,
					ticketStatus: ticketSegment.ticketStatus,
					boardedAt: ticketSegment.boardedAt,
					passengerName: ticketSnapshot.passengerName,
					passengerLastname: ticketSnapshot.passengerLastname,
					fromStationName: ticketSnapshot.fromStationName,
					toStationName: ticketSnapshot.toStationName,
					carriageNumber: carriages.carriageNumber,
					seatNumber: seatTemplatesList.seatNumber,
				})
				.from(ticketSegment)
				.leftJoin(ticketSnapshot, eq(ticketSnapshot.ticketId, ticketSegment.ticketId))
				.leftJoin(carriages, eq(carriages.carriageId, ticketSegment.carriageId))
				.leftJoin(seatTemplatesList, eq(seatTemplatesList.seatId, ticketSegment.seatId))
				.where(eq(ticketSegment.ticketId, ticketId))
				.limit(1);

			if (!row) {
				return null;
			}

			return {
				...row,
				boardedAt: normalizeTimestamp(row.boardedAt),
			};
		},

		async markAsBoarded(ticketId: string, tripId: string): Promise<{ boardedAt: string } | null> {
			const [updated] = await db
				.update(ticketSegment)
				.set({
					boardedAt: sql`NOW()`,
				})
				.where(
					and(
						eq(ticketSegment.ticketId, ticketId),
						eq(ticketSegment.tripId, tripId),
						eq(ticketSegment.ticketStatus, 'PAID'),
						isNull(ticketSegment.boardedAt),
					),
				)
				.returning({
					boardedAt: ticketSegment.boardedAt,
				});

			const boardedAt = normalizeTimestamp(updated?.boardedAt);
			return boardedAt ? { boardedAt } : null;
		},
	};
}

export type AttendantRepository = ReturnType<typeof createAttendantRepository>;