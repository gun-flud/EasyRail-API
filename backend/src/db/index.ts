import { drizzle } from 'drizzle-orm/node-postgres';

import * as schema from './schema.js';
import * as relations from './relations.js';

import type { Pool } from 'pg';

export default function createDb(pool: Pool) {
	return drizzle({ client: pool, 
                     schema: { ...schema, ...relations } 
                    });
}

export type Database = ReturnType<typeof createDb>;
