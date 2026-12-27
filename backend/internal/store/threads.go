package store

import (
	"context"
	"errors"
	"time"

	"github.com/jackc/pgx/v5"
)

const PageSize = 20

var ErrNotFound = errors.New("not found")

// The columns must be in the same order as the fields of Thread. Images come from listImages.
const selectActiveThreads = `
	SELECT th.id, t.slug, th.title, th.body,
	       (SELECT count(*) FROM replies r WHERE r.thread_id = th.id),
	       th.created_at, th.last_activity_at,
	       th.last_activity_at + interval '48 hours',
	       th.image_position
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
	ImagePosition  *string   `json:"image_position"`
	Images         []Image   `json:"images" db:"-"`
}

type Reply struct {
	ID            int64     `json:"id"`
	ThreadID      int64     `json:"thread_id"`
	Body          string    `json:"body"`
	CreatedAt     time.Time `json:"created_at"`
	ImagePosition *string   `json:"image_position"`
	Images        []Image   `json:"images" db:"-"`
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

	var ids []int64
	for _, thread := range threads {
		ids = append(ids, thread.ID)
	}
	images, err := listImages(ctx, s.pool, "thread_id", ids)
	if err != nil {
		return nil, false, err
	}
	for i := range threads {
		threads[i].Images = images[threads[i].ID]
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

	images, err := listImages(ctx, s.pool, "thread_id", []int64{id})
	if err != nil {
		return Thread{}, nil, err
	}
	thread.Images = images[id]

	rows, err = s.pool.Query(ctx,
		`SELECT id, thread_id, body, created_at, image_position FROM replies WHERE thread_id = $1 ORDER BY id`, id)
	if err != nil {
		return Thread{}, nil, err
	}
	replies, err := pgx.CollectRows(rows, pgx.RowToStructByPos[Reply])
	if err != nil {
		return Thread{}, nil, err
	}

	var replyIDs []int64
	for _, reply := range replies {
		replyIDs = append(replyIDs, reply.ID)
	}
	images, err = listImages(ctx, s.pool, "reply_id", replyIDs)
	if err != nil {
		return Thread{}, nil, err
	}
	for i := range replies {
		replies[i].Images = images[replies[i].ID]
		replies[i].CreatedAt = replies[i].CreatedAt.UTC()
	}
	return thread, replies, nil
}

func (s *Store) CreateThread(ctx context.Context, slug, title, body string, images PostImages) (Thread, error) {
	const query = `
		INSERT INTO threads (topic_id, title, body, image_position)
		SELECT id, $2, $3, $4
		FROM topics
		WHERE slug = $1 AND is_active
		RETURNING id, title, body, created_at, last_activity_at,
		          last_activity_at + interval '48 hours'
	`

	var t Thread
	err := pgx.BeginFunc(ctx, s.pool, func(tx pgx.Tx) error {
		err := tx.QueryRow(ctx, query, slug, title, body, images.Position).Scan(
			&t.ID,
			&t.Title,
			&t.Body,
			&t.CreatedAt,
			&t.LastActivityAt,
			&t.ExpiresAt,
		)
		if err != nil {
			return err
		}
		t.Images, err = connectImages(ctx, tx, "thread_id", t.ID, images.IDs)
		return err
	})
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return Thread{}, ErrNotFound
		}
		return Thread{}, err
	}

	t.TopicSlug = slug
	t.ImagePosition = images.Position
	t.toUTC()
	return t, nil
}

func (s *Store) CreateReply(ctx context.Context, threadID int64, body string, images PostImages) (Reply, error) {
	const updateThread = `
		UPDATE threads th
		SET last_activity_at = now()
		FROM topics t
		WHERE t.id = th.topic_id
		  AND th.id = $1
		  AND t.is_active
		  AND th.last_activity_at > now() - interval '48 hours'
	`
	const insertReply = `
		INSERT INTO replies (thread_id, body, image_position)
		VALUES ($1, $2, $3)
		RETURNING id, thread_id, body, created_at
	`

	var reply Reply
	err := pgx.BeginFunc(ctx, s.pool, func(tx pgx.Tx) error {
		result, err := tx.Exec(ctx, updateThread, threadID)
		if err != nil {
			return err
		}
		if result.RowsAffected() == 0 {
			return ErrNotFound
		}

		err = tx.QueryRow(ctx, insertReply, threadID, body, images.Position).Scan(
			&reply.ID,
			&reply.ThreadID,
			&reply.Body,
			&reply.CreatedAt,
		)
		if err != nil {
			return err
		}
		reply.Images, err = connectImages(ctx, tx, "reply_id", reply.ID, images.IDs)
		return err
	})
	if err != nil {
		return Reply{}, err
	}

	reply.ImagePosition = images.Position
	reply.CreatedAt = reply.CreatedAt.UTC()
	return reply, nil
}
