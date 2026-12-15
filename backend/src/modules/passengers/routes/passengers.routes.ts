import type { FastifyInstance, preHandlerHookHandler } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';

import type { Database } from '../../../db/index.js';
import { createPassengersController } from '../controllers/passengers.controller.js';
import type { ResolveUserId } from '../controllers/passengers.controller.js';
import { createPassengersRepository } from '../repositories/passengers.repository.js';
import {
	createPassengerSchema,
	deletePassengerSchema,
	listPassengersSchema,
} from '../schemas/passengers.schemas.js';
import { createPassengersService } from '../services/passengers.service.js';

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

	server.get('/api/passengers', { preHandler, schema: listPassengersSchema }, controller.list);
	server.post('/api/passengers', { preHandler, schema: createPassengerSchema }, controller.create);
	server.delete(
		'/api/passengers/:passengerId',
		{ preHandler, schema: deletePassengerSchema },
		controller.remove,
	);
}