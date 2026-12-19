import * as z from 'zod';
import { refundStatus } from '../../../db/schema.js';
import { errorResponseSchema } from '../../../shared/schemas/error.schema.js';

const uuidSchema = z.string().uuidv7();

export const refundParamsSchema = z.object({
	ticketId: uuidSchema,
});

export const refundBodySchema = z
	.object({
		reason: z.string().trim().min(1).max(255).optional(),
	})
	.default({});

export const refundResponseSchema = z.object({
	refundId: uuidSchema,
	ticketId: uuidSchema,
	amount: z.number().int().nonnegative(),
	reason: z.string().nullable(),
	refundStatus: z.enum(refundStatus.enumValues),
	createdAt: z.string(),
});

export const refundTicketSchema = {
	tags: ['Refunds'],
	summary: 'Refund a paid ticket',
	params: refundParamsSchema,
	body: refundBodySchema,
	response: {
		200: refundResponseSchema,
		400: errorResponseSchema,
		401: errorResponseSchema,
		403: errorResponseSchema,
		404: errorResponseSchema,
		409: errorResponseSchema,
	},
};

export type RefundBodyInput = z.infer<typeof refundBodySchema>;
export type RefundDto = z.infer<typeof refundResponseSchema>;