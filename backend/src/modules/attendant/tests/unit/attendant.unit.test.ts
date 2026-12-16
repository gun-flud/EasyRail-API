import type { FastifyRequest } from 'fastify';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
	BadRequestError,
	ConflictError,
	ForbiddenError,
	NotFoundError,
	UnauthorizedError,
} from '../../../../shared/errors/app-error.js';
import type {
	AttendantRepository,
	TicketVerificationRecord,
} from '../../repositories/attendant.repository.js';
import { requireConductorGuard } from '../../routes/attendant.routes.js';
import { createAttendantService } from '../../services/attendant.service.js';

const TRIP_ID = '0195a1b2-0000-7000-8000-000000000701';
const OTHER_TRIP_ID = '0195a1b2-0000-7000-8000-000000000702';
const TICKET_ID = '0195a1b2-0000-7000-8000-000000000901';

function makeTicket(
	overrides: Partial<TicketVerificationRecord> = {},
): TicketVerificationRecord {
	return {
		ticketId: TICKET_ID,
		tripId: TRIP_ID,
		ticketStatus: 'PAID',
		boardedAt: null,
		passengerName: 'Олег',
		passengerLastname: 'Бондаренко',
		fromStationName: 'Київ-Пасажирський',
		toStationName: 'Львів',
		carriageNumber: 2,
		seatNumber: 14,
		...overrides,
	};
}

describe('attendant.service & role guard', () => {
	const mockRepository: AttendantRepository = {
		findTicketById: vi.fn<AttendantRepository['findTicketById']>(),
		markAsBoarded: vi.fn<AttendantRepository['markAsBoarded']>(),
	};

	const service = createAttendantService(mockRepository);

	beforeEach(() => {
		vi.clearAllMocks();
	});

	it('verifies PAID ticket for matching trip and atomically sets boardedAt', async () => {
		const boardedAt = '2026-12-20T07:45:12.000Z';
		vi.mocked(mockRepository.findTicketById).mockResolvedValueOnce(makeTicket());
		vi.mocked(mockRepository.markAsBoarded).mockResolvedValueOnce({ boardedAt });

		const result = await service.verifyTicket({ ticketId: TICKET_ID, tripId: TRIP_ID });

		expect(mockRepository.markAsBoarded).toHaveBeenCalledWith(TICKET_ID, TRIP_ID);
		expect(result).toEqual({
			ticketId: TICKET_ID,
			tripId: TRIP_ID,
			ticketStatus: 'PAID',
			boardedAt,
			passengerName: 'Олег',
			passengerLastname: 'Бондаренко',
			carriageNumber: 2,
			seatNumber: 14,
			fromStationName: 'Київ-Пасажирський',
			toStationName: 'Львів',
		});
	});

	it.each(['HELD', 'EXPIRED', 'RETURNED'] as const)(
		'throws BadRequestError (400) for unpaid or non-active ticket status %s',
		async status => {
			vi.mocked(mockRepository.findTicketById).mockResolvedValueOnce(
				makeTicket({ ticketStatus: status }),
			);

			await expect(
				service.verifyTicket({ ticketId: TICKET_ID, tripId: TRIP_ID }),
			).rejects.toThrow(BadRequestError);
			expect(mockRepository.markAsBoarded).not.toHaveBeenCalled();
		},
	);

	it('throws BadRequestError (400) when ticket belongs to another trip', async () => {
		vi.mocked(mockRepository.findTicketById).mockResolvedValueOnce(
			makeTicket({ tripId: OTHER_TRIP_ID }),
		);

		await expect(
			service.verifyTicket({ ticketId: TICKET_ID, tripId: TRIP_ID }),
		).rejects.toThrow(BadRequestError);
		expect(mockRepository.markAsBoarded).not.toHaveBeenCalled();
	});

	it('throws ConflictError (409) on double scan when boardedAt is already set', async () => {
		vi.mocked(mockRepository.findTicketById).mockResolvedValueOnce(
			makeTicket({ boardedAt: '2026-12-20T07:40:00.000Z' }),
		);

		await expect(
			service.verifyTicket({ ticketId: TICKET_ID, tripId: TRIP_ID }),
		).rejects.toThrow(ConflictError);
		expect(mockRepository.markAsBoarded).not.toHaveBeenCalled();
	});

	it('throws ConflictError (409) when atomic update returns null due to concurrent scan', async () => {
		vi.mocked(mockRepository.findTicketById).mockResolvedValueOnce(makeTicket({ boardedAt: null }));
		vi.mocked(mockRepository.markAsBoarded).mockResolvedValueOnce(null);

		await expect(
			service.verifyTicket({ ticketId: TICKET_ID, tripId: TRIP_ID }),
		).rejects.toThrow(ConflictError);
		expect(mockRepository.markAsBoarded).toHaveBeenCalledTimes(1);
	});

	it('throws NotFoundError (404) when ticket does not exist', async () => {
		vi.mocked(mockRepository.findTicketById).mockResolvedValueOnce(null);

		await expect(
			service.verifyTicket({ ticketId: TICKET_ID, tripId: TRIP_ID }),
		).rejects.toThrow(NotFoundError);
		expect(mockRepository.markAsBoarded).not.toHaveBeenCalled();
	});

	it('enforces CONDUCTOR role in requireConductorGuard (401 / 403)', async () => {
		const unauthReq = {} as FastifyRequest;
		const passengerReq = { user: { userRole: 'PASSENGER' } } as unknown as FastifyRequest;
		const adminReq = { user: { userRole: 'ADMIN' } } as unknown as FastifyRequest;
		const conductorReq = { user: { userRole: 'CONDUCTOR' } } as unknown as FastifyRequest;

		await expect(requireConductorGuard(unauthReq)).rejects.toThrow(UnauthorizedError);
		await expect(requireConductorGuard(passengerReq)).rejects.toThrow(ForbiddenError);
		await expect(requireConductorGuard(adminReq)).rejects.toThrow(ForbiddenError);
		await expect(requireConductorGuard(conductorReq)).resolves.toBeUndefined();
	});
});