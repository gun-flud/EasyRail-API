import * as z from 'zod';

import { errorResponseSchema } from '../../../shared/schemas/error.schema.js';

export const stationResponseSchema = z.object({
	stationId: z.uuidv7(),
	stationName: z.string(),
	city: z.string(),
});

export const searchStationsQuerySchema = z.object({
	q: z.string().trim().max(100).optional(),
	limit: z.coerce.number().int().min(1).max(100).default(20),
	offset: z.coerce.number().int().min(0).default(0),
});

export const createStationBodySchema = z.object({
	stationName: z.string().trim().min(2).max(100),
	city: z.string().trim().min(2).max(50),
});

export const searchStationsSchema = {
	tags: ['stations'],
	summary: 'Пошук залізничних станцій за назвою або містом',
	querystring: searchStationsQuerySchema,
	response: {
		200: z.array(stationResponseSchema),
		400: errorResponseSchema,
	},
};

export const createStationSchema = {
	tags: ['stations'],
	summary: 'Створити нову станцію (лише для адміністратора)',
	body: createStationBodySchema,
	response: {
		201: stationResponseSchema,
		400: errorResponseSchema,
		401: errorResponseSchema,
		403: errorResponseSchema,
		409: errorResponseSchema,
	},
};

export type StationDto = z.infer<typeof stationResponseSchema>;
export type SearchStationsQuery = z.infer<typeof searchStationsQuerySchema>;
export type CreateStationInput = z.infer<typeof createStationBodySchema>;
