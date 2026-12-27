package db

import (
	"context"
	_ "embed"
	"fmt"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
)

//go:embed migrations/001_init.sql
var initSQL string

//go:embed migrations/002_images.sql
var imagesSQL string

//go:embed topics.sql
var topicsSQL string

func Setup(ctx context.Context, pool *pgxpool.Pool) error {
	return pgx.BeginFunc(ctx, pool, func(tx pgx.Tx) error {
		if _, err := tx.Exec(ctx, initSQL); err != nil {
			return fmt.Errorf("run 001_init.sql: %w", err)
		}
		if _, err := tx.Exec(ctx, imagesSQL); err != nil {
			return fmt.Errorf("run 002_images.sql: %w", err)
		}
		if _, err := tx.Exec(ctx, topicsSQL); err != nil {
			return fmt.Errorf("run topics.sql: %w", err)
		}
		return nil
	})
}
