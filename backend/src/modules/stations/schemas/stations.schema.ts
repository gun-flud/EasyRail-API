import * as z from 'zod';

export const stationResponseSchema = z.object({
	stationId: z.uuid(),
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
	tags: ['Stations'],
	summary: 'Search railway stations by name or city',
	querystring: searchStationsQuerySchema,
	response: { 200: z.array(stationResponseSchema) },
};

export const createStationSchema = {
	tags: ['Stations'],
	summary: 'Create a new station (ADMIN only)',
	body: createStationBodySchema,
	response: { 201: stationResponseSchema },
};

export type StationDto = z.infer<typeof stationResponseSchema>;
export type SearchStationsQuery = z.infer<typeof searchStationsQuerySchema>;
export type CreateStationInput = z.infer<typeof createStationBodySchema>;