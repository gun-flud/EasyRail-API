import { isPostgresError } from '../../../db/errors.js';
import {
	ConflictError,
	ForbiddenError,
	NotFoundError,
	UnauthorizedError,
} from '../../../shared/errors/app-error.js';
import type { PassengersRepository } from '../repositories/passengers.repository.js';
import type {
	CreatePassengerInput,
	ListPassengersQuery,
} from '../schemas/passengers.schemas.js';

export interface PassengerUser {
	userId?: string;
	role?: string;
}

function requirePassenger(user: PassengerUser | undefined): string {
	if (!user?.userId) {
		throw new UnauthorizedError();
	}

	if (user.role !== 'PASSENGER') {
		throw new ForbiddenError('Passenger role required');
	}

	return user.userId;
}

function getPgErrorCode(error: unknown): string | undefined {
	if (isPostgresError(error)) {
		return error.code;
	}
	if (
		typeof error === 'object' &&
		error !== null &&
		'cause' in error &&
		isPostgresError(error.cause)
	) {
		return error.cause.code;
	}
	return undefined;
}

export function createPassengersService(repository: PassengersRepository) {
	return {
		async list(user: PassengerUser | undefined, query: ListPassengersQuery) {
			const userId = requirePassenger(user);
			const items = await repository.findByUserId(userId, query.limit, query.offset);
			return { items };
		},

		async create(user: PassengerUser | undefined, input: CreatePassengerInput) {
			const userId = requirePassenger(user);
			return repository.create(userId, input);
		},

		async remove(user: PassengerUser | undefined, passengerId: string) {
			const userId = requirePassenger(user);

			try {
				const deleted = await repository.deleteByIdAndUser(passengerId, userId);
				if (!deleted) {
					throw new NotFoundError('Passenger not found');
				}
			} catch (error) {
				const code = getPgErrorCode(error);
				// PostgreSQL 18 повертає 23001 для ON DELETE RESTRICT.
				if (code === '23001' || code === '23503') {
					throw new ConflictError('Passenger is linked to existing tickets');
				}
				throw error;
			}
		},
	};
}

export type PassengersService = ReturnType<typeof createPassengersService>;
