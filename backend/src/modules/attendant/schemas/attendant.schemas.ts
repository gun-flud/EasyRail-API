import * as z from 'zod';

import { errorResponseSchema } from '../../../shared/schemas/error.schema.js';

export const verifyTicketBodySchema = z.object({
	ticketId: z.uuidv7(),
	tripId: z.uuidv7(),
});

export const verifyTicketResponseSchema = z.object({
	ticketId: z.uuidv7(),
	tripId: z.uuidv7(),
	ticketStatus: z.literal('PAID'),
	boardedAt: z.string(),
	passengerName: z.string().nullable(),
	passengerLastname: z.string().nullable(),
	carriageNumber: z.number().int().nullable(),
	seatNumber: z.number().int().nullable(),
	fromStationName: z.string().nullable(),
	toStationName: z.string().nullable(),
});

export const verifyTicketSchema = {
	tags: ['attendant'],
	summary: 'Перевірити квиток пасажира та зафіксувати посадку',
	description: 'Лише для провідника. Операція атомарно фіксує час посадки.',
	body: verifyTicketBodySchema,
	response: {
		200: verifyTicketResponseSchema,
		400: errorResponseSchema,
		401: errorResponseSchema,
		403: errorResponseSchema,
		404: errorResponseSchema,
		409: errorResponseSchema,
	},
};

export type VerifyTicketInput = z.infer<typeof verifyTicketBodySchema>;
export type VerifyTicketDto = z.infer<typeof verifyTicketResponseSchema>;
