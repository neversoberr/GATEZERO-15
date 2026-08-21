#!/usr/bin/env node
// ============================================================
// Schema-engine shim — speaks the Prisma schema-engine JSON-RPC
// protocol over stdio, backed by @prisma/schema-engine-wasm.
//
// Why: environments that cannot reach binaries.prisma.sh (this
// sandbox included) can point PRISMA_SCHEMA_ENGINE_BINARY at this
// file. The WASM engine implements db push / migrate / introspect
// with zero native binaries.
//
//   export PRISMA_SCHEMA_ENGINE_BINARY="$PWD/scripts/schema-engine-shim.mjs"
// ============================================================
import { SchemaEngine } from '@prisma/schema-engine-wasm';
import { PrismaLibSql } from '@prisma/adapter-libsql';
import { bindSqlAdapterFactory } from '@prisma/driver-adapter-utils';
import readline from 'node:readline';
import process from 'node:process';

const ENGINE_VERSION = 'e922089b7d7502aff4249d5da3420f6fa55fc6ad';

const args = process.argv.slice(2);

if (args.includes('--version') || args.includes('-v')) {
  console.log(`schema-engine-cli ${ENGINE_VERSION} (wasm shim)`);
  process.exit(0);
}

/** Extract the connection URL from `--datasource {"url": ...}` argv. */
function urlFromArgs() {
  const i = args.indexOf('--datasource');
  if (i !== -1 && args[i + 1]) {
    try {
      const parsed = JSON.parse(args[i + 1]);
      if (parsed && parsed.url) return parsed.url;
    } catch {
      /* fall through */
    }
  }
  return process.env.DATABASE_URL ?? 'file:./prisma/dev.db';
}

// CLI-mode invocations: `--datasource {...} cli can-connect-to-database`
// (and `cli create-database`). The Rust engine prints a log line and exits;
// we verify connectivity through libsql directly.
if (args.includes('can-connect-to-database') || args.includes('create-database')) {
  const url = urlFromArgs();
  try {
    const { createClient } = await import('@libsql/client');
    const client = createClient({ url });
    await client.execute('SELECT 1');
    client.close();
    process.stderr.write(
      `${JSON.stringify({
        level: 'INFO',
        target: 'schema_engine::logger',
        fields: { message: 'Connection established (wasm shim)' },
      })}\n`,
    );
    process.exit(0);
  } catch (err) {
    process.stderr.write(
      `${JSON.stringify({
        level: 'ERROR',
        target: 'schema_engine::logger',
        fields: {
          error_code: 'P1001',
          message: `Can't reach database at ${url} — ${err && err.message ? err.message : err}`,
        },
      })}\n`,
    );
    process.exit(1);
  }
}

const url = urlFromArgs();
const factory = new PrismaLibSql({ url });
// The WASM engine expects a bound, error-capturing driver-adapter
// factory — exactly what bindSqlAdapterFactory produces.
const adapter = bindSqlAdapterFactory(factory);
let engine = null;

function ensureEngine() {
  if (!engine) {
    engine = SchemaEngine.new(
      { datamodels: undefined },
      (log) => process.stderr.write(`${JSON.stringify(log)}\n`),
      adapter,
    );
  }
  return engine;
}

async function handle(method, params) {
  const e = await ensureEngine();
  switch (method) {
    case 'version':
      return `schema-engine-cli ${ENGINE_VERSION}`;
    case 'getDatabaseVersion':
      return e.version(params ?? null);
    case 'schemaPush':
      return e.schemaPush(params);
    case 'devDiagnostic':
      return e.devDiagnostic(params);
    case 'diagnoseMigrationHistory':
      return e.diagnoseMigrationHistory(params);
    case 'evaluateDataLoss':
      return e.evaluateDataLoss(params);
    case 'applyMigrations':
      return e.applyMigrations(params);
    case 'createMigration':
      return e.createMigration(params);
    case 'markMigrationApplied':
      return e.markMigrationApplied(params);
    case 'markMigrationRolledBack':
      return e.markMigrationRolledBack(params);
    case 'dbExecute':
      return e.dbExecute(params);
    case 'ensureConnectionValidity':
      return e.ensureConnectionValidity(params);
    case 'introspect':
      return e.introspect(params);
    case 'introspectSql':
      return e.introspectSql(params);
    case 'diff':
      return e.diff(params);
    case 'reset':
      return e.reset(params);
    case 'createDatabase':
      return e.createDatabase(params);
    default:
      throw new Error(`Unsupported RPC method: ${method}`);
  }
}

const rl = readline.createInterface({ input: process.stdin, terminal: false });

const DEBUG_LOG = process.env.SHIM_DEBUG_LOG;
const dlog = (msg) => {
  if (DEBUG_LOG) {
    try {
      require('node:fs').appendFileSync(DEBUG_LOG, `${new Date().toISOString()} ${msg}\n`);
    } catch {
      /* noop */
    }
  }
};
dlog(`START pid=${process.pid} argv=${JSON.stringify(process.argv.slice(2))} env=${process.env.DATABASE_URL}`);

rl.on('line', async (line) => {
  let req;
  try {
    req = JSON.parse(line);
  } catch {
    return; // ignore non-JSON noise
  }
  dlog(`REQ ${req.method} ${JSON.stringify(req.params ?? {}).slice(0, 400)}`);
  try {
    const result = await handle(req.method, req.params ?? {});
    process.stdout.write(`${JSON.stringify({ id: req.id, jsonrpc: '2.0', result: result ?? {} })}\n`);
    dlog(`RES ${req.method} ok`);
  } catch (err) {
    const message = err && err.message ? err.message : String(err);
    process.stdout.write(
      `${JSON.stringify({
        id: req.id,
        jsonrpc: '2.0',
        error: { code: -32000, message, data: { message } },
      })}\n`,
    );
    dlog(`RES ${req.method} error: ${message.slice(0, 300)}`);
  }
});

process.stdin.on('end', () => {
  if (engine && typeof engine.free === 'function') {
    try {
      engine.free();
    } catch {
      /* noop */
    }
  }
  process.exit(0);
});
