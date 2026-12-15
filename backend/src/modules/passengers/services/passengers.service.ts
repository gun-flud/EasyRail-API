import { isPostgresError } from '../../../db/errors.js';
import {
	ConflictError,
	NotFoundError,
	UnauthorizedError,
} from '../../../shared/errors/app-error.js';
import type { PassengersRepository } from '../repositories/passengers.repository.js';
import type {
	CreatePassengerInput,
	ListPassengersQuery,
	PassengerDto,
} from '../schemas/passengers.schemas.js';

function assertUserId(userId?: string): string {
	if (!userId) {
		throw new UnauthorizedError();
	}
	return userId;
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
		async list(
			userId: string | undefined,
			query: ListPassengersQuery,
		): Promise<{ items: PassengerDto[] }> {
			const ownerId = assertUserId(userId);
			const items = await repository.findByUserId(ownerId, query.limit, query.offset);
			return { items };
		},

		async create(userId: string | undefined, input: CreatePassengerInput): Promise<PassengerDto> {
			return repository.create(assertUserId(userId), input);
		},

		async remove(userId: string | undefined, passengerId: string): Promise<void> {
			const ownerId = assertUserId(userId);
			try {
				const deleted = await repository.deleteByIdAndUser(passengerId, ownerId);
				if (!deleted) {
					throw new NotFoundError('Passenger not found');
				}
			} catch (error) {
				if (getPgErrorCode(error) === '23503') {
					throw new ConflictError('Passenger is linked to existing tickets');
				}
				throw error;
			}
		},
	};
}

export type PassengersService = ReturnType<typeof createPassengersService>;