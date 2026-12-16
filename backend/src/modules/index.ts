import type { FastifyPluginAsyncZod } from "fastify-type-provider-zod";
import { tripsModule } from "./trips/index.js";
import { refundsModule } from "./refunds/index.js";

const apiRoutes: FastifyPluginAsyncZod = async (app) => {
    await app.register(tripsModule, { prefix: '/trips' });
    await app.register(refundsModule, {prefix: '/refunds'});
}

export default apiRoutes;
