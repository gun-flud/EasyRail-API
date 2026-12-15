import { isPostgresError } from '../../../db/errors.js';
import { ConflictError, NotFoundError } from '../../../shared/errors/app-error.js';
import type { PassengersRepository } from '../repositories/passengers.repository.js';
import type {
	CreatePassengerInput,
	ListPassengersQuery,
	PassengerDto,
} from '../schemas/passengers.schemas.js';

export function createPassengersService(repository: PassengersRepository) {
	return {
		async list(userId: string, query: ListPassengersQuery): Promise<{ items: PassengerDto[] }> {
			const items = await repository.findByUserId(userId, query.limit, query.offset);
			return { items };
		},

		async create(userId: string, input: CreatePassengerInput): Promise<PassengerDto> {
			return repository.create(userId, input);
		},

		async remove(userId: string, passengerId: string): Promise<void> {
			try {
				const deleted = await repository.deleteByIdAndUser(passengerId, userId);
				if (!deleted) {
					throw new NotFoundError('Passenger not found');
				}
			} catch (error) {
				if (isPostgresError(error) && error.code === '23503') {
					throw new ConflictError('Passenger is linked to existing tickets');
				}
				throw error;
			}
		},
	};
}

export type PassengersService = ReturnType<typeof createPassengersService>;
