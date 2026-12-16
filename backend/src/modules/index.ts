import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';

import { passengersModule } from './passengers/index.js';
import { stationsModule } from './stations/index.js';
import { tripsModule } from './trips/index.js';

const apiRoutes: FastifyPluginAsyncZod = async app => {
	await app.register(tripsModule, { prefix: '/trips' });
	await app.register(passengersModule, { prefix: '/passengers' });
	await app.register(stationsModule, { prefix: '/stations' });
};

export default apiRoutes;
