import { beforeEach, describe, expect, it, vi } from 'vitest';

import {
	BadRequestError,
	ConflictError,
	ForbiddenError,
} from '../../../shared/errors/app-error.js';

import type {
	PaymentsRepository,
	PaymentsTxRepository,
	TicketPaymentContext,
} from '../repositories/payments.repository.js';
import type { WebhookBodyInput } from '../schemas/payments.schemas.js';
import { buildWebhookSignaturePayload, signWebhookPayload } from '../services/payments.domain.js';
import { createPaymentsService } from '../services/payments.service.js';
import type { PaymentGateway, PaymentNotifier, PdfGenerator } from '../services/payments.service.js';

const USER_ID = '0195a1b2-0000-7000-8000-000000000001';
const OTHER_USER_ID = '0195a1b2-0000-7000-8000-000000000002';
const TICKET_ID = '0195a1b2-0000-7000-8000-000000000010';
const ORDER_ID = '0195a1b2-0000-7000-8000-000000000020';
const PASSENGER_ID = '0195a1b2-0000-7000-8000-000000000030';
const TRIP_ID = '0195a1b2-0000-7000-8000-000000000040';
const FROM_STOP_ID = '0195a1b2-0000-7000-8000-000000000050';
const TO_STOP_ID = '0195a1b2-0000-7000-8000-000000000060';
const WEBHOOK_SECRET = 'test_webhook_secret';
const NOW = new Date('2026-12-20T10:00:00.000Z');

function makeTicket(overrides: Partial<TicketPaymentContext> = {}): TicketPaymentContext {
	return {
		ticketId: TICKET_ID,
		orderId: ORDER_ID,
		ownerUserId: USER_ID,
		passengerId: PASSENGER_ID,
		tripId: TRIP_ID,
		fromStopId: FROM_STOP_ID,
		toStopId: TO_STOP_ID,
		ticketStatus: 'HELD',
		price: 45000,
		holdExpiresAt: new Date(NOW.getTime() + 5 * 60_000),
		paymentTransactionId: null,
		...overrides,
	};
}

function sign(body: WebhookBodyInput): string {
	return signWebhookPayload(buildWebhookSignaturePayload(body), WEBHOOK_SECRET);
}

describe('payments.service', () => {
	const mockTxRepo = {
		findTicketForPayment: vi.fn<PaymentsTxRepository['findTicketForPayment']>(),
		hasProcessedTransaction: vi.fn<PaymentsTxRepository['hasProcessedTransaction']>(),
		markTicketExpired: vi.fn<PaymentsTxRepository['markTicketExpired']>(),
		markTicketPaidAndFreezeSnapshot:
			vi.fn<PaymentsTxRepository['markTicketPaidAndFreezeSnapshot']>(),
	};

	const mockRepository: PaymentsRepository = {
		withTransaction<T>(fn: (txRepo: PaymentsTxRepository) => Promise<T>): Promise<T> {
			return fn(mockTxRepo);
		},
		updatePdfUrl: vi.fn<PaymentsRepository['updatePdfUrl']>(),
	};

	const mockGateway: PaymentGateway = {
		createSession: vi.fn<PaymentGateway['createSession']>(),
	};

	const mockPdfGenerator: PdfGenerator = {
		generate: vi.fn<PdfGenerator['generate']>(),
	};

	const mockNotifier: PaymentNotifier = {
		notifyTicketIssued: vi.fn<PaymentNotifier['notifyTicketIssued']>(),
		notifyPaymentFailed: vi.fn<PaymentNotifier['notifyPaymentFailed']>(),
	};

	const service = createPaymentsService(mockRepository, {
		webhookSecret: WEBHOOK_SECRET,
		gateway: mockGateway,
		pdfGenerator: mockPdfGenerator,
		notifier: mockNotifier,
		getNow: () => NOW,
	});

	beforeEach(() => {
		vi.clearAllMocks();
	});

	it('creates checkout session when hold is active', async () => {
		const ticket = makeTicket();
		mockTxRepo.findTicketForPayment.mockResolvedValueOnce(ticket);
		vi.mocked(mockGateway.createSession).mockResolvedValueOnce({
			invoiceId: 'inv_123',
			paymentUrl: 'https://pay.bank.ua/inv_123',
		});

		const result = await service.checkout(USER_ID, TICKET_ID);

		expect(result).toEqual({
			ticketId: TICKET_ID,
			invoiceId: 'inv_123',
			paymentUrl: 'https://pay.bank.ua/inv_123',
			amount: 45000,
			expiresAt: ticket.holdExpiresAt!.toISOString(),
		});
	});

	it('marks ticket EXPIRED and throws 410 Gone when hold expired before checkout', async () => {
		const expiredTicket = makeTicket({ holdExpiresAt: new Date(NOW.getTime() - 1000) });
		mockTxRepo.findTicketForPayment.mockResolvedValueOnce(expiredTicket);

		await expect(service.checkout(USER_ID, TICKET_ID)).rejects.toMatchObject({
			statusCode: 410,
			code: 'HOLD_EXPIRED',
		});
		expect(mockTxRepo.markTicketExpired).toHaveBeenCalledWith(TICKET_ID);
		expect(mockGateway.createSession).not.toHaveBeenCalled();
	});

	it('throws ForbiddenError when checking out foreign ticket', async () => {
		mockTxRepo.findTicketForPayment.mockResolvedValueOnce(makeTicket({ ownerUserId: OTHER_USER_ID }));

		await expect(service.checkout(USER_ID, TICKET_ID)).rejects.toThrow(ForbiddenError);
	});

	it('throws ConflictError when checking out already paid ticket', async () => {
		mockTxRepo.findTicketForPayment.mockResolvedValueOnce(makeTicket({ ticketStatus: 'PAID' }));

		await expect(service.checkout(USER_ID, TICKET_ID)).rejects.toThrow(ConflictError);
	});

	it('rejects webhook with invalid HMAC-SHA256 signature (403)', async () => {
		const body: WebhookBodyInput = {
			ticketId: TICKET_ID,
			transactionId: 'tx_1',
			status: 'SUCCESS',
			amount: 45000,
		};

		await expect(service.handleWebhook('invalid_signature', body)).rejects.toThrow(ForbiddenError);
		expect(mockTxRepo.findTicketForPayment).not.toHaveBeenCalled();
	});

	it('processes valid SUCCESS webhook, freezes snapshot and triggers DI stubs', async () => {
		const body: WebhookBodyInput = {
			ticketId: TICKET_ID,
			transactionId: 'tx_100',
			status: 'SUCCESS',
			amount: 45000,
		};
		mockTxRepo.findTicketForPayment.mockResolvedValueOnce(makeTicket());
		mockTxRepo.hasProcessedTransaction.mockResolvedValueOnce(false);
		vi.mocked(mockPdfGenerator.generate).mockResolvedValueOnce('/tickets/tx_100.pdf');

		const result = await service.handleWebhook(sign(body), body);

		expect(mockTxRepo.markTicketPaidAndFreezeSnapshot).toHaveBeenCalledWith({
			ticketId: TICKET_ID,
			orderId: ORDER_ID,
			passengerId: PASSENGER_ID,
			tripId: TRIP_ID,
			fromStopId: FROM_STOP_ID,
			toStopId: TO_STOP_ID,
			transactionId: 'tx_100',
		});
		expect(mockRepository.updatePdfUrl).toHaveBeenCalledWith(TICKET_ID, '/tickets/tx_100.pdf');
		expect(mockNotifier.notifyTicketIssued).toHaveBeenCalledWith(TICKET_ID, USER_ID);
		expect(result).toEqual({ ticketId: TICKET_ID, status: 'PROCESSED' });
	});

	it('handles duplicate webhook idempotently when ticket is already PAID', async () => {
		const body: WebhookBodyInput = {
			ticketId: TICKET_ID,
			transactionId: 'tx_100',
			status: 'SUCCESS',
			amount: 45000,
		};
		mockTxRepo.findTicketForPayment.mockResolvedValueOnce(
			makeTicket({ ticketStatus: 'PAID', paymentTransactionId: 'tx_100' }),
		);

		const result = await service.handleWebhook(sign(body), body);

		expect(result).toEqual({ ticketId: TICKET_ID, status: 'PROCESSED' });
		expect(mockTxRepo.markTicketPaidAndFreezeSnapshot).not.toHaveBeenCalled();
		expect(mockPdfGenerator.generate).not.toHaveBeenCalled();
	});

	it('throws BadRequestError when webhook payment amount mismatches ticket price', async () => {
		const body: WebhookBodyInput = {
			ticketId: TICKET_ID,
			transactionId: 'tx_bad_amount',
			status: 'SUCCESS',
			amount: 100,
		};
		mockTxRepo.findTicketForPayment.mockResolvedValueOnce(makeTicket({ price: 45000 }));
		mockTxRepo.hasProcessedTransaction.mockResolvedValueOnce(false);

		await expect(service.handleWebhook(sign(body), body)).rejects.toThrow(BadRequestError);
	});

	it('keeps hold active on FAILURE webhook when TTL has not expired', async () => {
		const body: WebhookBodyInput = {
			ticketId: TICKET_ID,
			transactionId: 'tx_fail_1',
			status: 'FAILURE',
			amount: 45000,
		};
		mockTxRepo.findTicketForPayment.mockResolvedValueOnce(makeTicket());
		mockTxRepo.hasProcessedTransaction.mockResolvedValueOnce(false);

		const result = await service.handleWebhook(sign(body), body);

		expect(result).toEqual({ ticketId: TICKET_ID, status: 'FAILED' });
		expect(mockTxRepo.markTicketExpired).not.toHaveBeenCalled();
		expect(mockNotifier.notifyPaymentFailed).toHaveBeenCalledWith(TICKET_ID, USER_ID, false);
	});

	it('marks ticket EXPIRED on FAILURE webhook when TTL has elapsed', async () => {
		const body: WebhookBodyInput = {
			ticketId: TICKET_ID,
			transactionId: 'tx_fail_2',
			status: 'FAILURE',
			amount: 45000,
		};
		mockTxRepo.findTicketForPayment.mockResolvedValueOnce(
			makeTicket({ holdExpiresAt: new Date(NOW.getTime() - 1000) }),
		);
		mockTxRepo.hasProcessedTransaction.mockResolvedValueOnce(false);

		const result = await service.handleWebhook(sign(body), body);

		expect(result).toEqual({ ticketId: TICKET_ID, status: 'EXPIRED' });
		expect(mockTxRepo.markTicketExpired).toHaveBeenCalledWith(TICKET_ID);
		expect(mockNotifier.notifyPaymentFailed).toHaveBeenCalledWith(TICKET_ID, USER_ID, true);
	});
});