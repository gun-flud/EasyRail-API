import type { StationsRepository } from '../repositories/stations.repository.js';
import type { CreateStationInput, StationDto } from '../schemas/stations.schema.js';

export function createStationsService(repository: StationsRepository) {
	return {
		async search(query?: string): Promise<StationDto[]> {
			const normalized = query?.trim() || undefined;
			return repository.findMany(normalized);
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