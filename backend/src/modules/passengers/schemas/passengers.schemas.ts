import * as z from 'zod';

export const createPassengerBodySchema = z.object({
	passengerName: z.string().trim().min(1).max(50),
	passengerLastname: z.string().trim().min(1).max(50),
});

export const passengerParamsSchema = z.object({
	passengerId: z.uuid(),
});

export const listPassengersQuerySchema = z.object({
	limit: z.coerce.number().int().min(1).max(100).default(20),
	offset: z.coerce.number().int().min(0).default(0),
});

export const passengerResponseSchema = z.object({
	passengerId: z.uuid(),
	passengerName: z.string(),
	passengerLastname: z.string(),
});

export const passengersListResponseSchema = z.object({
	items: z.array(passengerResponseSchema),
});

export const listPassengersSchema = {
	tags: ['Passengers'],
	summary: 'List saved passengers',
	querystring: listPassengersQuerySchema,
	response: { 200: passengersListResponseSchema },
};

export const createPassengerSchema = {
	tags: ['Passengers'],
	summary: 'Create saved passenger',
	body: createPassengerBodySchema,
	response: { 201: passengerResponseSchema },
};

export const deletePassengerSchema = {
	tags: ['Passengers'],
	summary: 'Delete saved passenger',
	params: passengerParamsSchema,
};

export type CreatePassengerInput = z.infer<typeof createPassengerBodySchema>;
export type ListPassengersQuery = z.infer<typeof listPassengersQuerySchema>;
export type PassengerDto = z.infer<typeof passengerResponseSchema>;