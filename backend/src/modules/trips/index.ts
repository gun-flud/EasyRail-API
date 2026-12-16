import type { FastifyPluginAsyncZod } from "fastify-type-provider-zod";

import tripsRoutes from "./routes/trips.routes.js";
import { createTripsController } from "./controllers/trips.controller.js";
import { createTripsService } from "./services/trips.service.js";
import { createTripsRepository } from "./repositories/trips.repository.js";


export const tripsModule: FastifyPluginAsyncZod = async (app) => {
    const repository = createTripsRepository(app.db);
    const service = createTripsService(repository);
    const controller = createTripsController(service);
    
    await app.register(tripsRoutes, { controller });
}