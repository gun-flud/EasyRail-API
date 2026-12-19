import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';

import { analyticsModule } from './analytics/index.js';
import { attendantModule } from './attendant/index.js';
import { passengersModule } from './passengers/index.js';
import { paymentsModule } from './payments/index.js';
import { stationsModule } from './stations/index.js';
import { tripsModule } from './trips/index.js';

const apiRoutes: FastifyPluginAsyncZod = async app => {
	await app.register(tripsModule, { prefix: '/trips' });
	await app.register(passengersModule, { prefix: '/passengers' });
	await app.register(attendantModule, { prefix: '/attendant' });
	await app.register(stationsModule, { prefix: '/stations' });
	await app.register(paymentsModule, { prefix: '/payments' });
	await app.register(analyticsModule, {
		db: app.db,
		prefix: '/admin/reports',
	});
};

export default apiRoutes;
