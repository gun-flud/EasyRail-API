import { vi, type Mock } from 'vitest';

import type {
	RefundsRepository,
	RefundsTxRepository,
} from '../../repositories/refunds.repository.js';

export type MockRefundsTxRepository = {
	[K in keyof RefundsTxRepository]: Mock<RefundsTxRepository[K]>;
};

export type MockRefundsRepository = RefundsRepository & {
	withTransaction: Mock<RefundsRepository['withTransaction']>;
};

export function createMockRefundsRepository(): {
	txRepo: MockRefundsTxRepository;
	repository: MockRefundsRepository;
} {
	const txRepo: MockRefundsTxRepository = {
		findTicketForRefund: vi.fn(),
		markTicketReturned: vi.fn(),
		createRefund: vi.fn(),
	};

	const repository = {
		withTransaction: vi.fn(async fn => fn(txRepo)),
	} as MockRefundsRepository;

	return { txRepo, repository };
}
