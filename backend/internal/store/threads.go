package store

import (
	"context"
	"errors"
	"time"

	"github.com/jackc/pgx/v5"
)

const PageSize = 20

var ErrNotFound = errors.New("not found")

// The columns must be in the same order as the fields of Thread.
const selectActiveThreads = `
	SELECT th.id, t.slug, th.title, th.body,
	       (SELECT count(*) FROM replies r WHERE r.thread_id = th.id),
	       th.created_at, th.last_activity_at,
	       th.last_activity_at + interval '48 hours'
	FROM threads th
	JOIN topics t ON t.id = th.topic_id
	WHERE t.is_active
	  AND th.last_activity_at > now() - interval '48 hours'`

type Thread struct {
	ID             int64     `json:"id"`
	TopicSlug      string    `json:"topic_slug"`
	Title          string    `json:"title"`
	Body           string    `json:"body"`
	ReplyCount     int64     `json:"reply_count"`
	CreatedAt      time.Time `json:"created_at"`
	LastActivityAt time.Time `json:"last_activity_at"`
	ExpiresAt      time.Time `json:"expires_at"`
}

type Reply struct {
	ID        int64     `json:"id"`
	ThreadID  int64     `json:"thread_id"`
	Body      string    `json:"body"`
	CreatedAt time.Time `json:"created_at"`
}

func (t *Thread) toUTC() {
	t.CreatedAt = t.CreatedAt.UTC()
	t.LastActivityAt = t.LastActivityAt.UTC()
	t.ExpiresAt = t.ExpiresAt.UTC()
}

func (s *Store) GetTopic(ctx context.Context, slug string) (Topic, error) {
	rows, err := s.pool.Query(ctx,
		`SELECT slug, name, description FROM topics WHERE slug = $1 AND is_active`, slug)
	if err != nil {
		return Topic{}, err
	}
	topic, err := pgx.CollectExactlyOneRow(rows, pgx.RowToStructByPos[Topic])
	if errors.Is(err, pgx.ErrNoRows) {
		return Topic{}, ErrNotFound
	}
	return topic, err
}

func (s *Store) ListThreads(ctx context.Context, slug string, page int) ([]Thread, bool, error) {
	hasMore := false
	rows, err := s.pool.Query(ctx, selectActiveThreads+`
		AND t.slug = $1
		ORDER BY th.last_activity_at DESC, th.id DESC
		LIMIT $2 OFFSET $3`,
		slug, PageSize+1, (page-1)*PageSize)
	if err != nil {
		return nil, hasMore, err
	}
	threads, err := pgx.CollectRows(rows, pgx.RowToStructByPos[Thread])
	if err != nil {
		return nil, hasMore, err
	}

	if len(threads) > PageSize {
		threads = threads[:PageSize]
		hasMore = true
	}
	for i := range threads {
		threads[i].toUTC()
	}
	return threads, hasMore, nil
}

func (s *Store) GetThread(ctx context.Context, id int64) (Thread, []Reply, error) {
	rows, err := s.pool.Query(ctx, selectActiveThreads+` AND th.id = $1`, id)
	if err != nil {
		return Thread{}, nil, err
	}
	thread, err := pgx.CollectExactlyOneRow(rows, pgx.RowToStructByPos[Thread])
	if errors.Is(err, pgx.ErrNoRows) {
		return Thread{}, nil, ErrNotFound
	}
	if err != nil {
		return Thread{}, nil, err
	}
	thread.toUTC()

	rows, err = s.pool.Query(ctx,
		`SELECT id, thread_id, body, created_at FROM replies WHERE thread_id = $1 ORDER BY id`, id)
	if err != nil {
		return Thread{}, nil, err
	}
	replies, err := pgx.CollectRows(rows, pgx.RowToStructByPos[Reply])
	if err != nil {
		return Thread{}, nil, err
	}
	for i := range replies {
		replies[i].CreatedAt = replies[i].CreatedAt.UTC()
	}
	return thread, replies, nil
}
