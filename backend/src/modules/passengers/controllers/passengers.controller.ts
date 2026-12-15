import { UnauthorizedError } from '../../../shared/errors/app-error.js';
import type { CreatePassengerInput, ListPassengersQuery } from '../schemas/passengers.schemas.js';
import type { PassengersService } from '../services/passengers.service.js';

export interface RequestWithUser {
	id: string;
	user?: { userId?: string } | null;
}

export type ResolveUserId = (request: RequestWithUser) => string;

export function defaultResolveUserId(request: RequestWithUser): string {
	if (request.user?.userId) {
		return request.user.userId;
	}
	throw new UnauthorizedError();
}

export function createPassengersController(
	service: PassengersService,
	resolveUserId: ResolveUserId = defaultResolveUserId,
) {
	return {
		async list(request: RequestWithUser, query: ListPassengersQuery) {
			return service.list(resolveUserId(request), query);
		},

		async create(request: RequestWithUser, body: CreatePassengerInput) {
			return service.create(resolveUserId(request), body);
		},

		async remove(request: RequestWithUser, passengerId: string) {
			await service.remove(resolveUserId(request), passengerId);
		},
	};
}
