import { z } from 'zod';

export const stationResponseSchema = z.object({
	stationId: z.string().uuid(),
	stationName: z.string(),
	city: z.string(),
});

export const searchStationsQuerySchema = z.object({
	q: z.string().trim().max(100).optional(),
});

export const createStationBodySchema = z.object({
	stationName: z.string().trim().min(2, 'Назва станції має містити мінімум 2 символи').max(120),
	city: z.string().trim().min(2, 'Назва міста має містити мінімум 2 символи').max(100),
});

export type StationDto = z.infer<typeof stationResponseSchema>;
export type SearchStationsQuery = z.infer<typeof searchStationsQuerySchema>;
export type CreateStationInput = z.infer<typeof createStationBodySchema>;