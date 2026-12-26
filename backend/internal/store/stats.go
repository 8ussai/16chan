package store

import (
	"context"
)

func (s *Store) CountPosts(ctx context.Context) (int64, error) {
	var total int64
	err := s.pool.QueryRow(ctx,
		`SELECT (SELECT count(*) FROM threads) + (SELECT count(*) FROM replies)`).Scan(&total)
	return total, err
}
