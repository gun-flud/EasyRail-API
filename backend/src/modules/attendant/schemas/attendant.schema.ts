import * as z from 'zod';

export const verifyTicketBodySchema = z.object({
	ticketId: z.uuid(),
	tripId: z.uuid(),
});

export const verifyTicketResponseSchema = z.object({
	ticketId: z.uuid(),
	tripId: z.uuid(),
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
	tags: ['Attendant'],
	summary: 'Verify passenger ticket and atomically record boarding (CONDUCTOR only)',
	body: verifyTicketBodySchema,
	response: { 200: verifyTicketResponseSchema },
};

export type VerifyTicketInput = z.infer<typeof verifyTicketBodySchema>;
export type VerifyTicketDto = z.infer<typeof verifyTicketResponseSchema>;