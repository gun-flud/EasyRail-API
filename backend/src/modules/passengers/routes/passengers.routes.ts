import type { FastifyInstance } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';

import type { PassengersController } from '../controllers/passengers.controller.js';
import {
	createPassengerSchema,
	deletePassengerSchema,
	listPassengersSchema,
} from '../schemas/passengers.schemas.js';

export default async function passengersRoutes(
	app: FastifyInstance,
	opts: { controller: PassengersController },
) {
	const server = app.withTypeProvider<ZodTypeProvider>();
	const { controller } = opts;

	server.get(
		'/',
		{ schema: listPassengersSchema, prefixTrailingSlash: 'no-slash' },
		controller.list,
	);
	server.post(
		'/',
		{ schema: createPassengerSchema, prefixTrailingSlash: 'no-slash' },
		controller.create,
	);
	server.delete('/:passengerId', { schema: deletePassengerSchema }, controller.remove);
}
