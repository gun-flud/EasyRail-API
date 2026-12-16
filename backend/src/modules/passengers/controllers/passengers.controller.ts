import type { ZodReply, ZodRequest } from '../../../shared/types/fastify.js';
import type {
	createPassengerSchema,
	deletePassengerSchema,
	listPassengersSchema,
} from '../schemas/passengers.schemas.js';
import type { PassengersService, PassengerUser } from '../services/passengers.service.js';

export interface RequestWithUser {
	id: string;
	user?: PassengerUser | null;
}

export type ResolveUserId = (request: RequestWithUser) => string | undefined;

export function defaultResolveUserId(request: RequestWithUser): string | undefined {
	return request.user?.userId;
}

export function createPassengersController(
	service: PassengersService,
	resolveUserId: ResolveUserId = defaultResolveUserId,
) {
	function getUser(request: RequestWithUser): PassengerUser {
		return { userId: resolveUserId(request), role: request.user?.role };
	}

	return {
		async list(
			request: ZodRequest<typeof listPassengersSchema>,
			reply: ZodReply<typeof listPassengersSchema>,
		) {
			const result = await service.list(getUser(request), request.query);
			return reply.code(200).send(result);
		},

		async create(
			request: ZodRequest<typeof createPassengerSchema>,
			reply: ZodReply<typeof createPassengerSchema>,
		) {
			const created = await service.create(getUser(request), request.body);
			return reply.code(201).send(created);
		},

		async remove(
			request: ZodRequest<typeof deletePassengerSchema>,
			reply: ZodReply<typeof deletePassengerSchema>,
		) {
			await service.remove(getUser(request), request.params.passengerId);
			return reply.code(204).send(null);
		},
	};
}

export type PassengersController = ReturnType<typeof createPassengersController>;
