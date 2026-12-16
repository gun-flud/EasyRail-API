import type { StationsRepository } from '../repositories/stations.repository.js';
import type { CreateStationInput, StationDto } from '../schemas/stations.schema.js';

export interface SearchStationsParams {
	q?: string;
	limit?: number;
	offset?: number;
}

export function createStationsService(repository: StationsRepository) {
	return {
		async search(params: SearchStationsParams = {}): Promise<StationDto[]> {
			const normalized = params.q?.trim() || undefined;
			return repository.findMany({
				query: normalized,
				limit: params.limit ?? 20,
				offset: params.offset ?? 0,
			});
		},

		async create(input: CreateStationInput): Promise<StationDto> {
			return repository.create({
				stationName: input.stationName.trim(),
				city: input.city.trim(),
			});
		},
	};
}

export type StationsService = ReturnType<typeof createStationsService>;