import { z } from 'zod';

export const getHealthSchema = {
	tags: ['System'],
	summary: 'Liveness check',
	response: {
		200: z.object({ status: z.literal('ok') }),
	},
};

export const getReadinessSchema = {
	tags: ['System'],
	summary: 'Database readiness check',
	response: {
		200: z.object({ status: z.literal('ok'), db: z.literal('healthy') }),
		503: z.object({ status: z.literal('error'), db: z.literal('unhealthy') }),
	},
};