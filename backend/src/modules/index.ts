import type { FastifyPluginAsyncZod } from "fastify-type-provider-zod";
import { tripsModule } from "./trips/index.js";

const apiRoutes: FastifyPluginAsyncZod = async (app) => {
    
    await app.register(tripsModule, { prefix: '/trips' });
}

export default apiRoutes;