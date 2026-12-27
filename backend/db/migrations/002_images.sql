CREATE TABLE IF NOT EXISTS images (
  id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  thread_id  BIGINT REFERENCES threads(id) ON DELETE CASCADE,
  reply_id   BIGINT REFERENCES replies(id) ON DELETE CASCADE,
  sort_order INT NOT NULL DEFAULT 0,
  data       BYTEA NOT NULL,
  width      INT NOT NULL,
  height     INT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK (thread_id IS NULL OR reply_id IS NULL)
);

CREATE INDEX IF NOT EXISTS images_thread_idx ON images (thread_id, sort_order);
CREATE INDEX IF NOT EXISTS images_reply_idx ON images (reply_id);

ALTER TABLE threads ADD COLUMN IF NOT EXISTS image_position TEXT
  CHECK (image_position IN ('top', 'bottom', 'left', 'right'));
ALTER TABLE replies ADD COLUMN IF NOT EXISTS image_position TEXT
  CHECK (image_position IN ('top', 'bottom', 'left', 'right'));