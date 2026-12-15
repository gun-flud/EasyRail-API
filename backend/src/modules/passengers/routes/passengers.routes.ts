import type { FastifyInstance, preHandlerHookHandler } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';

import { createPassengersController } from '../controllers/passengers.controller.js';
import type { ResolveUserId } from '../controllers/passengers.controller.js';
import { createPassengersRepository } from '../repositories/passengers.repository.js';
import {
	createPassengerBodySchema,
	listPassengersQuerySchema,
	passengerParamsSchema,
	passengerResponseSchema,
	passengersListResponseSchema,
} from '../schemas/passengers.schemas.js';
import { createPassengersService } from '../services/passengers.service.js';
import type { Database } from '../../../db/index.js';

export interface PassengersRoutesOptions {
	db: Database;
	preHandler?: preHandlerHookHandler;
	resolveUserId?: ResolveUserId;
}

export async function passengersRoutes(app: FastifyInstance, opts: PassengersRoutesOptions) {
	const repository = createPassengersRepository(opts.db);
	const service = createPassengersService(repository);
	const controller = createPassengersController(service, opts.resolveUserId);
	const server = app.withTypeProvider<ZodTypeProvider>();
	const preHandler = opts.preHandler ? [opts.preHandler] : undefined;

	server.get(
		'/api/passengers',
		{
			preHandler,
			schema: {
				tags: ['Passengers'],
				summary: 'List saved passengers',
				querystring: listPassengersQuerySchema,
				response: { 200: passengersListResponseSchema },
			},
		},
		async (request, reply) => {
			const result = await controller.list(request, request.query);
			return reply.status(200).send(result);
		},
	);

	server.post(
		'/api/passengers',
		{
			preHandler,
			schema: {
				tags: ['Passengers'],
				summary: 'Create saved passenger',
				body: createPassengerBodySchema,
				response: { 201: passengerResponseSchema },
			},
		},
		async (request, reply) => {
			const created = await controller.create(request, request.body);
			return reply.status(201).send(created);
		},
	);

	server.delete(
		'/api/passengers/:passengerId',
		{
			preHandler,
			schema: {
				tags: ['Passengers'],
				summary: 'Delete saved passenger',
				params: passengerParamsSchema,
			},
		},
		async (request, reply) => {
			await controller.remove(request, request.params.passengerId);
			return reply.status(204).send();
		},
	);
}
