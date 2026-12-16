import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';

import { passengersModule } from './passengers/index.js';
import { tripsModule } from './trips/index.js';

const apiRoutes: FastifyPluginAsyncZod = async app => {
	await app.register(tripsModule, { prefix: '/trips' });
	await app.register(passengersModule, { prefix: '/passengers' });
};

export default apiRoutes;
