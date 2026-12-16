import { checkDbConnection } from '../db/pool.js';
import type { ZodReply, ZodRequest } from '../shared/types/fastify.js';
import type { getHealthSchema, getReadinessSchema } from './health.schemas.js';

export async function getHealth(
	_request: ZodRequest<typeof getHealthSchema>,
	reply: ZodReply<typeof getHealthSchema>,
) {
	return reply.code(200).send({ status: 'ok' });
}

export async function getReadiness(
	request: ZodRequest<typeof getReadinessSchema>,
	reply: ZodReply<typeof getReadinessSchema>,
) {
	try {
		await checkDbConnection(request.server.pool);
		return reply.code(200).send({ status: 'ok', db: 'healthy' });
	} catch (err) {
		request.log.error(err, 'Database readiness check failed');
		return reply.code(503).send({ status: 'error', db: 'unhealthy' });
	}
}