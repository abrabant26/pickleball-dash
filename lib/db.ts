import { createClient, type Client } from '@libsql/client';

let _client: Client | null = null;

export function getDb(): Client {
  if (_client) return _client;
  _client = createClient({
    url: process.env.TURSO_DATABASE_URL ?? 'file:./data/rally.db',
    authToken: process.env.TURSO_AUTH_TOKEN,
  });
  return _client;
}
