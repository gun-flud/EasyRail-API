import { asc, ilike, or } from 'drizzle-orm';
import { isPostgresError } from '../../../db/errors.js';
import type { Database } from '../../../db/index.js';
import { stations } from '../../../db/schema.js';
import { ConflictError } from '../../../shared/errors/app-error.js';
import type { CreateStationInput, StationDto } from '../schemas/stations.schemas.js';

export interface FindStationsParams {
	query?: string;
	limit?: number;
	offset?: number;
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

function escapeLikePattern(value: string): string {
	return value.replaceAll('\\', '\\\\').replaceAll('%', '\\%').replaceAll('_', '\\_');
}

export function createStationsRepository(db: Database) {
	return {
		async findMany(params: FindStationsParams = {}): Promise<StationDto[]> {
			const trimmed = params.query?.trim();
			const pattern = trimmed ? `%${escapeLikePattern(trimmed)}%` : undefined;
			const limit = params.limit ?? 20;
			const offset = params.offset ?? 0;

			return db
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
				.orderBy(asc(stations.stationName), asc(stations.city), asc(stations.stationId))
				.limit(limit)
				.offset(offset);
		},

		async create(input: CreateStationInput): Promise<StationDto> {
			try {
				const [created] = await db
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
				if (isUniqueViolation(error)) {
					throw new ConflictError(
						`Station "${input.stationName}" in "${input.city}" already exists`,
					);
				}
				throw error;
			}
		},
	};
}

export type StationsRepository = ReturnType<typeof createStationsRepository>;