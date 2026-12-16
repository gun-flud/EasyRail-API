import type { FastifyPluginAsyncZod } from "fastify-type-provider-zod";
import { tripsModule } from "./trips/index.js";
import { paymentsModule } from "./payments/index.js";

const apiRoutes: FastifyPluginAsyncZod = async (app) => {
    
    await app.register(tripsModule, { prefix: '/trips' });
    await app.register(paymentsModule);
}

export default apiRoutes;