import type { FastifyReply, FastifyRequest } from 'fastify';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
	ConflictError,
	ForbiddenError,
	UnauthorizedError,
} from '../../../../shared/errors/app-error.js';
import type { StationsRepository } from '../../repositories/stations.repository.js';
import { requireAdminGuard } from '../../routes/stations.routes.js';
import { createStationsService } from '../../services/stations.service.js';

const STATION_ID = '0195a1b2-0000-7000-8000-000000000101';

describe('stations.service & role guard', () => {
	const mockRepository: StationsRepository = {
		findMany: vi.fn<StationsRepository['findMany']>(),
		create: vi.fn<StationsRepository['create']>(),
	};

	const service = createStationsService(mockRepository);

	beforeEach(() => {
		vi.resetAllMocks();
	});

	it('returns bounded stations list when search query is empty or whitespace', async () => {
		const stations = [{ stationId: STATION_ID, stationName: 'Київ-Пасажирський', city: 'Київ' }];
		vi.mocked(mockRepository.findMany).mockResolvedValueOnce(stations);

		const result = await service.search({ q: '   ', limit: 20, offset: 0 });

		expect(mockRepository.findMany).toHaveBeenCalledWith({
			query: undefined,
			limit: 20,
			offset: 0,
		});
		expect(result).toEqual(stations);
	});

	it('passes trimmed search query and pagination to repository', async () => {
		vi.mocked(mockRepository.findMany).mockResolvedValueOnce([]);

		await service.search({ q: '  Львів  ', limit: 10, offset: 5 });

		expect(mockRepository.findMany).toHaveBeenCalledWith({
			query: 'Львів',
			limit: 10,
			offset: 5,
		});
	});

	it('trims fields when creating a station', async () => {
		const created = { stationId: STATION_ID, stationName: 'Житомир', city: 'Житомир' };
		vi.mocked(mockRepository.create).mockResolvedValueOnce(created);

		const result = await service.create({ stationName: '  Житомир ', city: ' Житомир  ' });

		expect(mockRepository.create).toHaveBeenCalledWith({
			stationName: 'Житомир',
			city: 'Житомир',
		});
		expect(result).toEqual(created);
	});

	it('propagates ConflictError on duplicate station (409)', async () => {
		vi.mocked(mockRepository.create).mockRejectedValueOnce(
			new ConflictError('Station already exists'),
		);

		await expect(
			service.create({ stationName: 'Київ-Пасажирський', city: 'Київ' }),
		).rejects.toThrow(ConflictError);
	});

	it('blocks unauthenticated requests (401) and non-admin roles (403) in requireAdminGuard', async () => {
		const reply = {} as FastifyReply;
		const unauthReq = {} as FastifyRequest;
		const passengerReq = { user: { userRole: 'PASSENGER' } } as unknown as FastifyRequest;
		const adminReq = { user: { userRole: 'ADMIN' } } as unknown as FastifyRequest;

		await expect(requireAdminGuard.call({} as never, unauthReq, reply, vi.fn())).rejects.toThrow(
			UnauthorizedError,
		);
		await expect(
			requireAdminGuard.call({} as never, passengerReq, reply, vi.fn()),
		).rejects.toThrow(ForbiddenError);
		await expect(
			requireAdminGuard.call({} as never, adminReq, reply, vi.fn()),
		).resolves.toBeUndefined();
	});
});