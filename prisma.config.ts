import 'dotenv/config';
import { defineConfig } from 'prisma/config';

// Prisma 7 CLI configuration. The client itself runs engine-free via
// the TypeScript query compiler + libsql driver adapter (see src/lib/prisma.ts).
export default defineConfig({
  schema: 'prisma/schema.prisma',
  // Connection URL for CLI commands (db push / migrate). The runtime
  // client receives its own adapter URL in src/lib/prisma.ts.
  datasource: {
    url: process.env.DATABASE_URL ?? 'file:./prisma/dev.db',
  },
  migrations: {
    seed: 'npx tsx prisma/seed.ts',
  },
});
