package store

import (
	"context"
	"errors"

	"github.com/jackc/pgx/v5"
)

var ErrImageExpired = errors.New("image expired")

type Image struct {
	URL    string `json:"url"`
	Width  int    `json:"width"`
	Height int    `json:"height"`
}

type PostImages struct {
	IDs      []string
	Position *string // nil when there is no text or no pictures
}

func (s *Store) SaveImage(ctx context.Context, data []byte, width, height int) (string, error) {
	var id string
	err := s.pool.QueryRow(ctx,
		`INSERT INTO images (data, width, height) VALUES ($1, $2, $3) RETURNING id::text`,
		data, width, height).Scan(&id)
	return id, err
}

func connectImages(ctx context.Context, tx pgx.Tx, column string, postID int64, ids []string) ([]Image, error) {
	if len(ids) == 0 {
		return []Image{}, nil
	}

	result, err := tx.Exec(ctx, `
		UPDATE images SET `+column+` = $1, sort_order = chosen.place
		FROM unnest($2::uuid[]) WITH ORDINALITY AS chosen(id, place)
		WHERE images.id = chosen.id AND thread_id IS NULL AND reply_id IS NULL`,
		postID, ids)
	if err != nil {
		return nil, err
	}
	if result.RowsAffected() != int64(len(ids)) {
		return nil, ErrImageExpired
	}

	images, err := listImages(ctx, tx, column, []int64{postID})
	return images[postID], err
}

// querier is the pool or a transaction.
type querier interface {
	Query(ctx context.Context, sql string, args ...any) (pgx.Rows, error)
}

// listImages gets the pictures of many posts in one query. The column is thread_id or reply_id.
func listImages(ctx context.Context, q querier, column string, postIDs []int64) (map[int64][]Image, error) {
	images := make(map[int64][]Image, len(postIDs))
	for _, id := range postIDs {
		images[id] = []Image{}
	}

	rows, err := q.Query(ctx, `
		SELECT `+column+`, '/api/images/' || id, width, height
		FROM images
		WHERE `+column+` = ANY($1)
		ORDER BY `+column+`, sort_order`, postIDs)
	if err != nil {
		return nil, err
	}

	var postID int64
	var image Image
	_, err = pgx.ForEachRow(rows, []any{&postID, &image.URL, &image.Width, &image.Height}, func() error {
		images[postID] = append(images[postID], image)
		return nil
	})
	return images, err
}

func (s *Store) GetImage(ctx context.Context, id string) ([]byte, error) {
	var data []byte
	err := s.pool.QueryRow(ctx, `
		SELECT i.data
		FROM images i
		LEFT JOIN replies r ON r.id = i.reply_id
		JOIN threads th ON th.id = COALESCE(i.thread_id, r.thread_id)
		JOIN topics t ON t.id = th.topic_id
		WHERE i.id = $1
		  AND t.is_active
		  AND th.last_activity_at > now() - interval '48 hours'`, id).Scan(&data)
	if errors.Is(err, pgx.ErrNoRows) {
		return nil, ErrNotFound
	}
	return data, err
}

func (s *Store) DeleteOldImages(ctx context.Context) (int64, error) {
	result, err := s.pool.Exec(ctx, `
		DELETE FROM images i
		WHERE (i.thread_id IS NULL AND i.reply_id IS NULL AND i.created_at < now() - interval '1 hour')
		   OR EXISTS (
		     SELECT 1 FROM threads th
		     WHERE th.id = COALESCE(i.thread_id, (SELECT r.thread_id FROM replies r WHERE r.id = i.reply_id))
		       AND th.last_activity_at <= now() - interval '48 hours 5 minutes')`)
	return result.RowsAffected(), err
}
