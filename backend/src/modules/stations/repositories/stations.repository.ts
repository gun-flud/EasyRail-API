import { asc, ilike, or } from 'drizzle-orm';

import type { Database } from '../../../db/index.js';
import { stations } from '../../../db/schema.js';
import type { CreateStationInput, StationDto } from '../schemas/stations.schema.js';

export class DuplicateStationError extends Error {
	readonly statusCode = 409;

	constructor(stationName: string, city: string) {
		super(`Станція "${stationName}" у місті "${city}" вже існує`);
		this.name = 'DuplicateStationError';
	}
}

function isPgUniqueViolation(error: unknown): boolean {
	if (typeof error !== 'object' || error === null) return false;

	const err = error as { code?: unknown; cause?: { code?: unknown } };
	return err.code === '23505' || err.cause?.code === '23505';
}

function escapeLikePattern(value: string): string {
	return value.replaceAll('\\', '\\\\').replaceAll('%', '\\%').replaceAll('_', '\\_');
}

export class StationsRepository {
	constructor(private readonly db: Database) {}

	async findMany(searchQuery?: string): Promise<StationDto[]> {
		const trimmed = searchQuery?.trim();
		const pattern = trimmed ? `%${escapeLikePattern(trimmed)}%` : undefined;

		return this.db
			.select({
				stationId: stations.stationId,
				stationName: stations.stationName,
				city: stations.city,
			})
			.from(stations)
			.where(
				pattern
					? or(ilike(stations.stationName, pattern), ilike(stations.city, pattern))
					: undefined,
			)
			.orderBy(asc(stations.stationName), asc(stations.city));
	}

	async create(input: CreateStationInput): Promise<StationDto> {
		try {
			const [created] = await this.db
				.insert(stations)
				.values({
					stationName: input.stationName,
					city: input.city,
				})
				.returning({
					stationId: stations.stationId,
					stationName: stations.stationName,
					city: stations.city,
				});

			if (!created) {
				throw new Error('Failed to return created station row');
			}

			return created;
		} catch (error) {
			if (isPgUniqueViolation(error)) {
				throw new DuplicateStationError(input.stationName, input.city);
			}
			throw error;
		}
	}
}