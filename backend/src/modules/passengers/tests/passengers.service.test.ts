import { beforeEach, describe, expect, it, vi } from 'vitest';

import {
	ConflictError,
	NotFoundError,
	UnauthorizedError,
} from '../../../shared/errors/app-error.js';
import type { PassengersRepository } from '../repositories/passengers.repository.js';
import { createPassengersService } from '../services/passengers.service.js';

const USER_ID = '0195a1b2-0000-7000-8000-000000000001';
const PASSENGER_ID = '0195a1b2-0000-7000-8000-000000000010';

describe('passengers.service', () => {
	const mockRepository = {
		findByUserId: vi.fn<PassengersRepository['findByUserId']>(),
		create: vi.fn<PassengersRepository['create']>(),
		deleteByIdAndUser: vi.fn<PassengersRepository['deleteByIdAndUser']>(),
	};

	const service = createPassengersService(mockRepository);

	beforeEach(() => {
		vi.clearAllMocks();
	});

	it('throws UnauthorizedError when userId is missing', async () => {
		await expect(service.list(undefined, { limit: 20, offset: 0 })).rejects.toThrow(
			UnauthorizedError,
		);
	});

	it('lists saved passengers for current user with pagination', async () => {
		const expected = [
			{ passengerId: PASSENGER_ID, passengerName: 'Іван', passengerLastname: 'Коваленко' },
		];
		mockRepository.findByUserId.mockResolvedValueOnce(expected);

		const result = await service.list(USER_ID, { limit: 20, offset: 0 });

		expect(mockRepository.findByUserId).toHaveBeenCalledWith(USER_ID, 20, 0);
		expect(result).toEqual({ items: expected });
	});

	it('creates a saved passenger for current user', async () => {
		const input = { passengerName: 'Олена', passengerLastname: 'Шевченко' };
		const created = { passengerId: PASSENGER_ID, ...input };
		mockRepository.create.mockResolvedValueOnce(created);

		const result = await service.create(USER_ID, input);

		expect(mockRepository.create).toHaveBeenCalledWith(USER_ID, input);
		expect(result).toEqual(created);
	});

	it('deletes passenger when owned by user', async () => {
		mockRepository.deleteByIdAndUser.mockResolvedValueOnce(true);

		await expect(service.remove(USER_ID, PASSENGER_ID)).resolves.toBeUndefined();
		expect(mockRepository.deleteByIdAndUser).toHaveBeenCalledWith(PASSENGER_ID, USER_ID);
	});

	it('throws NotFoundError when passenger does not exist or belongs to another user', async () => {
		mockRepository.deleteByIdAndUser.mockResolvedValueOnce(false);

		await expect(service.remove(USER_ID, PASSENGER_ID)).rejects.toThrow(NotFoundError);
	});

	it('throws ConflictError on Drizzle-wrapped PostgreSQL foreign key violation (23503)', async () => {
		const pgError = Object.assign(new Error('foreign key violation'), { code: '23503' });
		const drizzleError = new Error('Failed query', { cause: pgError });
		mockRepository.deleteByIdAndUser.mockRejectedValueOnce(drizzleError);

		await expect(service.remove(USER_ID, PASSENGER_ID)).rejects.toThrow(ConflictError);
	});

	it('rethrows unexpected database errors', async () => {
		mockRepository.deleteByIdAndUser.mockRejectedValueOnce(new Error('Connection lost'));

		await expect(service.remove(USER_ID, PASSENGER_ID)).rejects.toThrow('Connection lost');
	});
});