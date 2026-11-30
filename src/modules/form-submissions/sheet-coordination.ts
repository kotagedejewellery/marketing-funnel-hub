import "server-only";

import { createHash } from "node:crypto";
import postgres from "postgres";
import { parseDatabaseUrl } from "@/lib/env/database-url";

let client: ReturnType<typeof postgres> | undefined;

export function sheetDestinationKey(spreadsheetId: string, sheetName: string) {
  return createHash("sha256")
    .update(JSON.stringify([spreadsheetId, sheetName.toLowerCase()]))
    .digest("hex");
}

export async function withSheetLock<T>(
  key: string,
  exclusive: boolean,
  operation: () => Promise<T>,
): Promise<T> {
  client ??= postgres(parseDatabaseUrl(process.env.DATABASE_URL), {
    max: 5,
    prepare: false,
    ssl: process.env.DATABASE_SSL === "false" ? false : "require",
    idle_timeout: 30,
  });
  return client.begin(async (transaction) => {
    await transaction`set local lock_timeout = '8s'`;
    if (exclusive)
      await transaction`select pg_advisory_xact_lock(hashtextextended(${key}, 0))`;
    else
      await transaction`select pg_advisory_xact_lock_shared(hashtextextended(${key}, 0))`;
    return await operation();
  }) as Promise<T>;
}
