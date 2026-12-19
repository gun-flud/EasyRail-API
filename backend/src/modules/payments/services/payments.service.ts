import { createHmac, timingSafeEqual } from 'node:crypto';

import { isPostgresError } from '../../../db/errors.js';
import {
	AppError,
	BadRequestError,
	ConflictError,
	ForbiddenError,
	NotFoundError,
	UnauthorizedError,
} from '../../../shared/errors/app-error.js';
import type { PaymentsRepository } from '../repositories/payments.repository.js';
import type { CheckoutDto, WebhookBodyInput, WebhookDto } from '../schemas/payments.schemas.js';

export interface PaymentGateway {
	createSession(input: {
		ticketId: string;
		amount: number;
	}): Promise<{ invoiceId: string; paymentUrl: string }>;
}

export interface PdfGenerator {
	generate(ticketId: string): Promise<string | null>;
}

export interface PaymentNotifier {
	notifyTicketIssued(ticketId: string, userId: string): Promise<void>;
	notifyPaymentFailed(ticketId: string, userId: string, expired: boolean): Promise<void>;
}

export interface PaymentsServiceDeps {
	webhookSecret: string;
	gateway?: PaymentGateway;
	pdfGenerator?: PdfGenerator;
	notifier?: PaymentNotifier;
	getNow?: () => Date;
}

const defaultGateway: PaymentGateway = {
	async createSession(input) {
		return {
			invoiceId: `inv_${input.ticketId}`,
			paymentUrl: `https://pay.easyrail.local/checkout/${input.ticketId}`,
		};
	},
};

const defaultPdfGenerator: PdfGenerator = {
	async generate(ticketId) {
		return `/tickets/${ticketId}.pdf`;
	},
};

const defaultNotifier: PaymentNotifier = {
	async notifyTicketIssued() {},
	async notifyPaymentFailed() {},
};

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

function assertUserId(userId?: string): string {
	if (!userId) {
		throw new UnauthorizedError();
	}
	return userId;
}

function isUniqueViolation(error: unknown): boolean {
	if (isPostgresError(error) && error.code === '23505') {
		return true;
	}
	return (
		typeof error === 'object' &&
		error !== null &&
		'cause' in error &&
		isPostgresError(error.cause) &&
		error.cause.code === '23505'
	);
}

async function checkout(
	repository: PaymentsRepository,
	gateway: PaymentGateway,
	getNow: () => Date,
	userId: string | undefined,
	ticketId: string,
): Promise<CheckoutDto> {
	const ownerId = assertUserId(userId);

	const holdCheck = await repository.withTransaction(async txRepo => {
		const ticket = await txRepo.findTicketForPayment(ticketId);
		if (!ticket) {
			throw new NotFoundError('Ticket not found');
		}
		if (ticket.ownerUserId !== ownerId) {
			throw new ForbiddenError('You do not own this ticket');
		}
		if (ticket.ticketStatus === 'PAID' || ticket.ticketStatus === 'RETURNED') {
			throw new ConflictError('Ticket is already paid or returned');
		}

		const now = getNow();
		if (ticket.ticketStatus === 'EXPIRED' || !isHoldActive(ticket.holdExpiresAt, now)) {
			if (ticket.ticketStatus === 'HELD') {
				await txRepo.markTicketExpired(ticketId);
			}
			return { expired: true as const };
		}

		return {
			expired: false as const,
			amount: ticket.price,
			expiresAt: ticket.holdExpiresAt!.toISOString(),
		};
	});

	if (holdCheck.expired) {
		throw new AppError(410, 'HOLD_EXPIRED', 'Reservation hold has expired');
	}

	const session = await gateway.createSession({ ticketId, amount: holdCheck.amount });

	return {
		ticketId,
		invoiceId: session.invoiceId,
		paymentUrl: session.paymentUrl,
		amount: holdCheck.amount,
		expiresAt: holdCheck.expiresAt,
	};
}

async function handleWebhook(
	repository: PaymentsRepository,
	deps: PaymentsServiceDeps,
	pdfGenerator: PdfGenerator,
	notifier: PaymentNotifier,
	getNow: () => Date,
	signature: string | undefined,
	input: WebhookBodyInput,
): Promise<WebhookDto> {
	const payload = buildWebhookSignaturePayload(input);
	if (!verifyWebhookSignature(payload, signature, deps.webhookSecret)) {
		throw new ForbiddenError('Invalid webhook signature');
	}

	let txResult: {
		status: 'PROCESSED' | 'FAILED' | 'EXPIRED';
		userId: string;
		newlyPaid: boolean;
	};

	try {
		txResult = await repository.withTransaction(async txRepo => {
			const ticket = await txRepo.findTicketForPayment(input.ticketId);
			if (!ticket) {
				throw new NotFoundError('Ticket not found');
			}

			if (
				ticket.ticketStatus === 'PAID' ||
				(await txRepo.hasProcessedTransaction(input.transactionId))
			) {
				return { status: 'PROCESSED', userId: ticket.ownerUserId, newlyPaid: false };
			}

			const now = getNow();
			const holdActive = isHoldActive(ticket.holdExpiresAt, now);

			if (input.status === 'FAILURE') {
				if (!holdActive && ticket.ticketStatus === 'HELD') {
					await txRepo.markTicketExpired(input.ticketId);
					return { status: 'EXPIRED', userId: ticket.ownerUserId, newlyPaid: false };
				}
				return { status: 'FAILED', userId: ticket.ownerUserId, newlyPaid: false };
			}

			if (ticket.ticketStatus === 'EXPIRED' || !holdActive) {
				if (ticket.ticketStatus === 'HELD') {
					await txRepo.markTicketExpired(input.ticketId);
				}
				return { status: 'EXPIRED', userId: ticket.ownerUserId, newlyPaid: false };
			}

			if (ticket.ticketStatus !== 'HELD') {
				throw new ConflictError('Ticket cannot be paid in current status');
			}

			if (input.amount !== ticket.price) {
				throw new BadRequestError('Payment amount does not match ticket price');
			}

			await txRepo.markTicketPaidAndFreezeSnapshot({
				ticketId: ticket.ticketId,
				orderId: ticket.orderId,
				passengerId: ticket.passengerId,
				tripId: ticket.tripId,
				fromStopId: ticket.fromStopId,
				toStopId: ticket.toStopId,
				transactionId: input.transactionId,
			});

			return { status: 'PROCESSED', userId: ticket.ownerUserId, newlyPaid: true };
		});
	} catch (error) {
		if (isUniqueViolation(error)) {
			return { ticketId: input.ticketId, status: 'PROCESSED' };
		}
		throw error;
	}

	if (txResult.newlyPaid) {
		const pdfUrl = await pdfGenerator.generate(input.ticketId);
		if (pdfUrl) {
			await repository.updatePdfUrl(input.ticketId, pdfUrl);
		}
		await notifier.notifyTicketIssued(input.ticketId, txResult.userId);
	} else if (txResult.status === 'FAILED' || txResult.status === 'EXPIRED') {
		await notifier.notifyPaymentFailed(
			input.ticketId,
			txResult.userId,
			txResult.status === 'EXPIRED',
		);
	}

	return { ticketId: input.ticketId, status: txResult.status };
}

export function createPaymentsService(repository: PaymentsRepository, deps: PaymentsServiceDeps) {
	const gateway = deps.gateway ?? defaultGateway;
	const pdfGenerator = deps.pdfGenerator ?? defaultPdfGenerator;
	const notifier = deps.notifier ?? defaultNotifier;
	const getNow = deps.getNow ?? (() => new Date());

	return {
		checkout: (userId: string | undefined, ticketId: string) =>
			checkout(repository, gateway, getNow, userId, ticketId),
		handleWebhook: (signature: string | undefined, input: WebhookBodyInput) =>
			handleWebhook(repository, deps, pdfGenerator, notifier, getNow, signature, input),
	};
}

export type PaymentsService = ReturnType<typeof createPaymentsService>;
