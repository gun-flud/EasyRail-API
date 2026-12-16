import * as z from 'zod';

export const checkoutParamsSchema = z.object({
	ticketId: z.uuid(),
});

export const checkoutResponseSchema = z.object({
	ticketId: z.uuid(),
	invoiceId: z.string(),
	paymentUrl: z.string(),
	amount: z.number().int().positive(),
	expiresAt: z.string(),
});

export const webhookHeadersSchema = z.object({
	'x-signature': z.string().optional(),
});

export const webhookBodySchema = z.object({
	ticketId: z.uuid(),
	transactionId: z.string().trim().min(1).max(128),
	status: z.enum(['SUCCESS', 'FAILURE']),
	amount: z.number().int().positive(),
});

export const webhookResponseSchema = z.object({
	ticketId: z.uuid(),
	status: z.enum(['PROCESSED', 'FAILED', 'EXPIRED']),
});

export const checkoutSessionSchema = {
	tags: ['Payments'],
	summary: 'Initiate checkout session for held ticket',
	params: checkoutParamsSchema,
	response: { 200: checkoutResponseSchema },
};

export const paymentWebhookSchema = {
	tags: ['Payments'],
	summary: 'Handle payment gateway webhook callback',
	headers: webhookHeadersSchema,
	body: webhookBodySchema,
	response: { 200: webhookResponseSchema },
};

export type CheckoutDto = z.infer<typeof checkoutResponseSchema>;
export type WebhookBodyInput = z.infer<typeof webhookBodySchema>;
export type WebhookDto = z.infer<typeof webhookResponseSchema>;