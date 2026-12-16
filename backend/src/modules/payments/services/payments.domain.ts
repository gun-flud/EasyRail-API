import { createHmac, timingSafeEqual } from 'node:crypto';

import type { WebhookBodyInput } from '../schemas/payments.schemas.js';

export function isHoldActive(holdExpiresAt: Date | null, now: Date = new Date()): boolean {
	return holdExpiresAt !== null && holdExpiresAt.getTime() > now.getTime();
}

export function buildWebhookSignaturePayload(input: WebhookBodyInput): string {
	return JSON.stringify({
		ticketId: input.ticketId,
		transactionId: input.transactionId,
		status: input.status,
		amount: input.amount,
	});
}

export function signWebhookPayload(payload: string, secret: string): string {
	return createHmac('sha256', secret).update(payload).digest('hex');
}

export function verifyWebhookSignature(
	payload: string,
	signature: string | undefined,
	secret: string,
): boolean {
	if (!signature) {
		return false;
	}

	const expected = Buffer.from(signWebhookPayload(payload, secret), 'utf8');
	const actual = Buffer.from(signature.trim().toLowerCase(), 'utf8');

	if (expected.length !== actual.length) {
		return false;
	}

	return timingSafeEqual(expected, actual);
}