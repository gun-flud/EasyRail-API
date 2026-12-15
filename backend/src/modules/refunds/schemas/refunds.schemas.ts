import * as z from 'zod';

export const refundParamsSchema = z.object({
	ticketId: z.uuid(),
});

export const refundBodySchema = z
	.object({
		reason: z.string().trim().min(1).max(255).optional(),
	})
	.default({});

export const refundResponseSchema = z.object({
	refundId: z.uuid(),
	ticketId: z.uuid(),
	amount: z.number().int().nonnegative(),
	reason: z.string().nullable(),
	refundStatus: z.enum(['PENDING', 'COMPLETED', 'REJECTED']),
	createdAt: z.string(),
});

export const refundTicketSchema = {
	tags: ['Refunds'],
	summary: 'Refund a paid ticket',
	params: refundParamsSchema,
	body: refundBodySchema,
	response: { 200: refundResponseSchema },
};

export type RefundBodyInput = z.infer<typeof refundBodySchema>;
export type RefundDto = z.infer<typeof refundResponseSchema>;