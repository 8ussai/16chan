import { execFileSync } from 'node:child_process'

/** The temporary topic used by the browser tests. */
export const TEST_TOPIC = 'e2e-test'

/** Runs SQL in the real database: docker compose up -d */
export function sql(query: string): string {
  return execFileSync(
    'docker',
    ['compose', 'exec', '-T', 'db', 'sh', '-c', 'psql -qAt -v ON_ERROR_STOP=1 -U "$POSTGRES_USER" -d "$POSTGRES_DB"'],
    { cwd: '..', input: query, encoding: 'utf8' },
  ).trim()
}

export function deleteTestTopic() {
  sql(`
    DELETE FROM replies WHERE thread_id IN
      (SELECT th.id FROM threads th JOIN topics t ON t.id = th.topic_id WHERE t.slug = '${TEST_TOPIC}');
    DELETE FROM threads WHERE topic_id IN (SELECT id FROM topics WHERE slug = '${TEST_TOPIC}');
    DELETE FROM topics WHERE slug = '${TEST_TOPIC}';
  `)
}
