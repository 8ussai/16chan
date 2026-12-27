package store

import "context"

func (s *Store) SaveImage(ctx context.Context, data []byte, width, height int) (string, error) {
	var id string
	err := s.pool.QueryRow(ctx,
		`INSERT INTO images (data, width, height) VALUES ($1, $2, $3) RETURNING id::text`,
		data, width, height).Scan(&id)
	return id, err
}
