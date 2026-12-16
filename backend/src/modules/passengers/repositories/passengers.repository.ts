import { and, asc, eq } from 'drizzle-orm';

import type { Database } from '../../../db/index.js';
import { passengers } from '../../../db/schema.js';
import type { CreatePassengerInput, PassengerDto } from '../schemas/passengers.schemas.js';

export function createPassengersRepository(db: Database) {
	return {
		async findByUserId(userId: string, limit: number, offset: number): Promise<PassengerDto[]> {
			return db
				.select({
					passengerId: passengers.passengerId,
					passengerName: passengers.passengerName,
					passengerLastname: passengers.passengerLastname,
				})
				.from(passengers)
				.where(eq(passengers.userId, userId))
				.orderBy(
					asc(passengers.passengerLastname),
					asc(passengers.passengerName),
					asc(passengers.passengerId),
				)
				.limit(limit)
				.offset(offset);
		},

		async create(userId: string, input: CreatePassengerInput): Promise<PassengerDto> {
			const [created] = await db
				.insert(passengers)
				.values({
					userId,
					passengerName: input.passengerName,
					passengerLastname: input.passengerLastname,
				})
				.returning({
					passengerId: passengers.passengerId,
					passengerName: passengers.passengerName,
					passengerLastname: passengers.passengerLastname,
				});

			if (!created) {
				throw new Error('Failed to create passenger');
			}

			return created;
		},

		async deleteByIdAndUser(passengerId: string, userId: string): Promise<boolean> {
			const [deleted] = await db
				.delete(passengers)
				.where(and(eq(passengers.passengerId, passengerId), eq(passengers.userId, userId)))
				.returning({ passengerId: passengers.passengerId });

			return Boolean(deleted);
		},
	};
}

export type PassengersRepository = ReturnType<typeof createPassengersRepository>;
