package store

import (
	"context"
	"errors"

	"github.com/jackc/pgx/v5"
)

var ErrImageExpired = errors.New("image expired")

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

func connectImages(ctx context.Context, tx pgx.Tx, column string, postID int64, ids []string) error {
	if len(ids) == 0 {
		return nil
	}

	result, err := tx.Exec(ctx, `
		UPDATE images SET `+column+` = $1, sort_order = chosen.place
		FROM unnest($2::uuid[]) WITH ORDINALITY AS chosen(id, place)
		WHERE images.id = chosen.id AND thread_id IS NULL AND reply_id IS NULL`,
		postID, ids)
	if err != nil {
		return err
	}
	if result.RowsAffected() != int64(len(ids)) {
		return ErrImageExpired
	}
	return nil
}
