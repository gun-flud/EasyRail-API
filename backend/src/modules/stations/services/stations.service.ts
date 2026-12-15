import type { StationsRepository } from '../repositories/stations.repository.js';
import type { CreateStationInput, StationDto } from '../schemas/stations.schema.js';

export class StationsService {
	constructor(private readonly stationsRepository: StationsRepository) {}

	async searchStations(query?: string): Promise<StationDto[]> {
		const normalizedQuery = query?.trim() || undefined;
		return this.stationsRepository.findMany(normalizedQuery);
	}

	async createStation(input: CreateStationInput): Promise<StationDto> {
		return this.stationsRepository.create({
			stationName: input.stationName.trim(),
			city: input.city.trim(),
		});
	}
}