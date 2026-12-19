const HOUR_MS = 60 * 60 * 1000;
const TWO_HOURS_MS = 2 * HOUR_MS;
const TWENTY_FOUR_HOURS_MS = 24 * HOUR_MS;

export function isRefundAllowed(departureTime: Date, now: Date = new Date()): boolean {
	return departureTime.getTime() - now.getTime() >= TWO_HOURS_MS;
}

export function calculateRefundAmount(
	priceKopecks: number,
	departureTime: Date,
	now: Date = new Date(),
): number {
	const diffMs = departureTime.getTime() - now.getTime();
	const rate = diffMs > TWENTY_FOUR_HOURS_MS ? 90 : 70;
	return Math.floor((priceKopecks * rate) / 100);
}