import { deleteTestTopics, POSTING_TOPIC, sql, TEST_TOPIC } from './database.ts'

/** Runs once before all browser tests. The function it returns runs once after them. */
export default function setup() {
  deleteTestTopics() // in case an earlier run was stopped in the middle

  // 22 active threads, so there are two pages, and one expired thread.
  sql(`
    INSERT INTO topics (slug, name, description) VALUES
      ('${TEST_TOPIC}', 'قسم الفحص', 'مؤقت'),
      ('${POSTING_TOPIC}', 'قسم النشر', 'مؤقت');

    INSERT INTO threads (topic_id, title, body, created_at, last_activity_at)
    SELECT id, 'موضوع رقم ' || n, 'نص الموضوع', now() - n * interval '1 hour', now() - n * interval '1 hour'
    FROM topics, generate_series(2, 22) n WHERE slug = '${TEST_TOPIC}';

    INSERT INTO threads (topic_id, title, body, created_at, last_activity_at)
    SELECT id, 'الموضوع الأحدث', E'السطر الأول\\n<b>السطر الثاني</b>\\n' || repeat('طويل', 100),
           now() - interval '3 hours', now() - interval '5 minutes'
    FROM topics WHERE slug = '${TEST_TOPIC}';

    INSERT INTO replies (thread_id, body, created_at)
    SELECT id, 'الرد رقم ' || n, now() - (15 - n * 5) * interval '1 minute'
    FROM threads, generate_series(1, 2) n WHERE title = 'الموضوع الأحدث';

    INSERT INTO threads (topic_id, title, body, last_activity_at)
    SELECT id, 'موضوع منتهٍ', 'نص', now() - interval '49 hours' FROM topics WHERE slug = '${TEST_TOPIC}';
  `)

  return deleteTestTopics
}
