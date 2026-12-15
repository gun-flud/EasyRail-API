import type { FastifyPluginAsyncZod } from "fastify-type-provider-zod";
import tripsRoutes from "./trips/routes/trips.routes.js";

const apiRoutes: FastifyPluginAsyncZod = async (app) => {
    
    await app.register(tripsRoutes, { prefix: '/trips' });
}

export default apiRoutes;