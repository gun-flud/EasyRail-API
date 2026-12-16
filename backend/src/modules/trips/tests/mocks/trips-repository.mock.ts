import { vi, type Mock } from 'vitest';

import type { TripsRepository } from '../../repositories/trips.repository.js';

// Mapped-тип перетворює кожен метод інтерфейсу TripsRepository на типізований Vitest Mock.
// Це гарантує автодоповнення та перевірку типів у .mockResolvedValue(...) і .toHaveBeenCalledWith(...).
export type MockTripsRepository = {
	[K in keyof TripsRepository]: Mock<TripsRepository[K]>;
};

export function createMockTripsRepository(): MockTripsRepository {
	return {
		findTripsByRoute: vi.fn(),
		findScheduleByTripId: vi.fn(),
		findActiveSegmentsByTripId: vi.fn(),
		findSeatTemplatesByTripId: vi.fn(),
		findStopOrder: vi.fn(),
		findTripSeatsWithAvailability: vi.fn(),
	};
}