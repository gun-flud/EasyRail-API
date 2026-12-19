import { z } from 'zod';

import { errorResponseSchema } from '../../../shared/schemas/error.schema.js';

const uuidSchema = z.string().uuidv7();

export const checkoutParamsSchema = z.object({
	ticketId: uuidSchema,
});

export const checkoutResponseSchema = z.object({
	ticketId: uuidSchema,
	invoiceId: z.string(),
	paymentUrl: z.string(),
	amount: z.number().int().positive(),
	expiresAt: z.string(),
});

export const webhookHeadersSchema = z.object({
	'x-signature': z.string().optional(),
});

export const webhookBodySchema = z.object({
	ticketId: uuidSchema,
	transactionId: z.string().trim().min(1).max(128),
	status: z.enum(['SUCCESS', 'FAILURE']),
	amount: z.number().int().positive(),
});

export const webhookResponseSchema = z.object({
	ticketId: uuidSchema,
	status: z.enum(['PROCESSED', 'FAILED', 'EXPIRED']),
});

export const checkoutSessionSchema = {
	tags: ['payments'],
	summary: 'Initiate checkout session for held ticket',
	params: checkoutParamsSchema,
	response: {
		200: checkoutResponseSchema,
		400: errorResponseSchema,
		401: errorResponseSchema,
		403: errorResponseSchema,
		404: errorResponseSchema,
		409: errorResponseSchema,
		410: errorResponseSchema,
	},
};

export const paymentWebhookSchema = {
	tags: ['payments'],
	summary: 'Handle payment gateway webhook callback',
	headers: webhookHeadersSchema,
	body: webhookBodySchema,
	response: {
		200: webhookResponseSchema,
		400: errorResponseSchema,
		403: errorResponseSchema,
		404: errorResponseSchema,
		409: errorResponseSchema,
	},
};

export type CheckoutParams = z.infer<typeof checkoutParamsSchema>;
export type CheckoutDto = z.infer<typeof checkoutResponseSchema>;
export type WebhookHeaders = z.infer<typeof webhookHeadersSchema>;
export type WebhookBodyInput = z.infer<typeof webhookBodySchema>;
export type WebhookDto = z.infer<typeof webhookResponseSchema>;
