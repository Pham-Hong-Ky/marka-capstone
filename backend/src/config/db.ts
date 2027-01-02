import { Prisma, PrismaClient } from '@prisma/client';
import env from './env.js';
import softDeleteExtension from './prismaExtensions.js';

const baseLogLevels: Prisma.LogLevel[] = env.NODE_ENV === 'development' ? ['warn', 'error'] : ['error'];

const basePrisma = new PrismaClient({
  log: env.PRISMA_QUERY_LOG
    ? [{ emit: 'event', level: 'query' }, ...baseLogLevels]
    : baseLogLevels,
});

type QueryListener = (event: Prisma.QueryEvent) => void;

export const onQuery = (listener: QueryListener) =>
  (basePrisma as unknown as { $on(event: 'query', cb: QueryListener): void }).$on('query', listener);

const prisma = basePrisma.$extends(softDeleteExtension);

export { basePrisma };
export default prisma;
