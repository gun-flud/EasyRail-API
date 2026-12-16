import type { FastifyInstance } from "fastify";
import type { ZodTypeProvider } from "fastify-type-provider-zod";
import type { TripsController } from "../controllers/trips.controller.js";
import { 
        getTripAvailableSeatsSchema, 
        getTripScheduleSchema, 
        getTripsSchema } from '../schemas/trips.schemas.js';

export default async function tripsRoutes (app: FastifyInstance, opts: { controller: TripsController }) {

    const trips = app.withTypeProvider<ZodTypeProvider>();

    trips.get('/search', { schema: getTripsSchema }, opts.controller.getTrips);

    trips.get('/:tripId/schedule', { schema: getTripScheduleSchema }, opts.controller.getSchedule);

    trips.get('/:tripId/seats', { schema: getTripAvailableSeatsSchema }, opts.controller.getAvailableSeats);

}