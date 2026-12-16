import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { PassengersRepository } from '../../repositories/passengers.repository.js';
import { createPassengersService } from '../../services/passengers.service.js';

const user = { userId: '0195a1b2-0000-7000-8000-000000000001', role: 'PASSENGER' };
const passengerId = '0195a1b2-0000-7000-8000-000000000010';
const input = { passengerName: 'Олена', passengerLastname: 'Шевченко' };
const passenger = { passengerId, ...input };
const query = { limit: 10, offset: 5 };

describe('passengers.service', () => {
	const repository = {
		findByUserId: vi.fn<PassengersRepository['findByUserId']>(),
		create: vi.fn<PassengersRepository['create']>(),
		deleteByIdAndUser: vi.fn<PassengersRepository['deleteByIdAndUser']>(),
	};

	const service = createPassengersService(repository);

	beforeEach(() => {
		vi.resetAllMocks();
	});

	it('401: без користувача не звертається до БД', async () => {
		await expect(service.list(undefined, query)).rejects.toMatchObject({ statusCode: 401 });
		expect(repository.findByUserId).not.toHaveBeenCalled();
	});

	it.each(['ADMIN', 'CONDUCTOR', undefined])('403: роль %s не дає доступу', async role => {
		const other = { ...user, role };
		const forbidden = { statusCode: 403 };

		await expect(service.list(other, query)).rejects.toMatchObject(forbidden);
		await expect(service.create(other, input)).rejects.toMatchObject(forbidden);
		await expect(service.remove(other, passengerId)).rejects.toMatchObject(forbidden);

		expect(repository.findByUserId).not.toHaveBeenCalled();
		expect(repository.create).not.toHaveBeenCalled();
		expect(repository.deleteByIdAndUser).not.toHaveBeenCalled();
	});

	it('передає ID власника та параметри пагінації', async () => {
		repository.findByUserId.mockResolvedValueOnce([passenger]);

		expect(await service.list(user, query)).toEqual({ items: [passenger] });
		expect(repository.findByUserId).toHaveBeenCalledWith(user.userId, 10, 5);
	});

	it('створює попутника для поточного користувача', async () => {
		repository.create.mockResolvedValueOnce(passenger);

		expect(await service.create(user, input)).toEqual(passenger);
		expect(repository.create).toHaveBeenCalledWith(user.userId, input);
	});

	it('видаляє попутника за його ID та ID власника', async () => {
		repository.deleteByIdAndUser.mockResolvedValueOnce(true);

		await expect(service.remove(user, passengerId)).resolves.toBeUndefined();
		expect(repository.deleteByIdAndUser).toHaveBeenCalledWith(passengerId, user.userId);
	});

	it('404: попутник чужий або відсутній', async () => {
		repository.deleteByIdAndUser.mockResolvedValueOnce(false);

		await expect(service.remove(user, passengerId)).rejects.toMatchObject({ statusCode: 404 });
	});

	it.each(['23001', '23503'])('409: Drizzle передає код %s через cause', async code => {
		const cause = Object.assign(new Error('Delete restricted'), { code });
		repository.deleteByIdAndUser.mockRejectedValueOnce(new Error('Failed query', { cause }));

		await expect(service.remove(user, passengerId)).rejects.toMatchObject({
			statusCode: 409,
			code: 'CONFLICT',
		});
	});

	it('передає інші помилки БД далі', async () => {
		const error = new Error('Connection lost');
		repository.deleteByIdAndUser.mockRejectedValueOnce(error);

		await expect(service.remove(user, passengerId)).rejects.toBe(error);
	});
});
