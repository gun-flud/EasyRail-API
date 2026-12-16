import { z } from 'zod';

import { errorResponseSchema } from '../../../shared/schemas/error.schema.js';

export const createPassengerBodySchema = z.object({
	passengerName: z.string().trim().min(1).max(50),
	passengerLastname: z.string().trim().min(1).max(50),
});

export const passengerParamsSchema = z.object({
	passengerId: z.uuidv7(),
});

export const listPassengersQuerySchema = z.object({
	limit: z.coerce.number().int().min(1).max(100).default(20),
	offset: z.coerce.number().int().min(0).default(0),
});

export const passengerResponseSchema = z.object({
	passengerId: z.uuidv7(),
	passengerName: z.string(),
	passengerLastname: z.string(),
});

export const passengersListResponseSchema = z.object({
	items: z.array(passengerResponseSchema),
});

export const listPassengersSchema = {
	tags: ['passengers'],
	summary: 'Отримати список своїх попутників',
	querystring: listPassengersQuerySchema,
	response: {
		200: passengersListResponseSchema,
		400: errorResponseSchema,
		401: errorResponseSchema,
		403: errorResponseSchema,
	},
};

export const createPassengerSchema = {
	tags: ['passengers'],
	summary: 'Додати попутника',
	body: createPassengerBodySchema,
	response: {
		201: passengerResponseSchema,
		400: errorResponseSchema,
		401: errorResponseSchema,
		403: errorResponseSchema,
	},
};

export const deletePassengerSchema = {
	tags: ['passengers'],
	summary: 'Видалити свого попутника',
	description: '404 — попутника не знайдено серед ваших. 409 — з ним пов’язано квиток.',
	params: passengerParamsSchema,
	response: {
		204: z.null().describe('Попутника видалено. Відповідь без тіла.'),
		400: errorResponseSchema,
		401: errorResponseSchema,
		403: errorResponseSchema,
		404: errorResponseSchema,
		409: errorResponseSchema,
	},
};

export type CreatePassengerInput = z.infer<typeof createPassengerBodySchema>;
export type ListPassengersQuery = z.infer<typeof listPassengersQuerySchema>;
export type PassengerDto = z.infer<typeof passengerResponseSchema>;
