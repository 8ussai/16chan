package db

import (
	"context"
	"os"
	"testing"

	"github.com/jackc/pgx/v5/pgxpool"
	"github.com/joho/godotenv"
)

const testSchema = "test_setup"

// newEmptyDatabase makes an empty schema, so the test doesn't touch the real tables.
func newEmptyDatabase(t *testing.T) *pgxpool.Pool {
	t.Helper()
	ctx := context.Background()
	_ = godotenv.Load("../../.env")

	config, err := pgxpool.ParseConfig(os.Getenv("DATABASE_URL"))
	if err != nil {
		t.Fatal(err)
	}
	config.ConnConfig.RuntimeParams["search_path"] = testSchema
	pool, err := pgxpool.NewWithConfig(ctx, config)
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(pool.Close)

	dropSchema := func() {
		if _, err := pool.Exec(ctx, `DROP SCHEMA IF EXISTS `+testSchema+` CASCADE`); err != nil {
			t.Errorf("drop the test schema: %v", err)
		}
	}
	dropSchema()
	t.Cleanup(dropSchema)
	if _, err := pool.Exec(ctx, `CREATE SCHEMA `+testSchema); err != nil {
		t.Fatal(err)
	}
	return pool
}

func TestSetupAddsImagesToAnOldDatabase(t *testing.T) {
	ctx := context.Background()
	pool := newEmptyDatabase(t)
	exec := func(sql string) error {
		_, err := pool.Exec(ctx, sql)
		return err
	}

	// The database before pictures, with one thread and one reply. Both get the id 1.
	for _, sql := range []string{
		initSQL,
		`INSERT INTO topics (slug, name, description) VALUES ('old', 'old', 'old')`,
		`INSERT INTO threads (topic_id, title, body) VALUES (1, 'old', 'old')`,
		`INSERT INTO replies (thread_id, body) VALUES (1, 'old')`,
	} {
		if err := exec(sql); err != nil {
			t.Fatal(err)
		}
	}
	// It runs at every start, so the second time must work too.
	for range 2 {
		if err := Setup(ctx, pool); err != nil {
			t.Fatal(err)
		}
	}

	var oldPosts int
	err := pool.QueryRow(ctx, `
		SELECT count(*) FROM threads th JOIN replies r ON r.thread_id = th.id
		WHERE th.title = 'old' AND th.image_position IS NULL AND r.image_position IS NULL`).Scan(&oldPosts)
	if err != nil {
		t.Fatal(err)
	}
	if oldPosts != 1 {
		t.Errorf("expected the old thread and reply to stay, got %d", oldPosts)
	}

	for name, sql := range map[string]string{
		"unknown thread position":         `UPDATE threads SET image_position = 'middle'`,
		"unknown reply position":          `UPDATE replies SET image_position = 'middle'`,
		"picture in a thread and a reply": `INSERT INTO images (data, width, height, thread_id, reply_id) VALUES ('x', 1, 1, 1, 1)`,
		"picture in a missing thread":     `INSERT INTO images (data, width, height, thread_id) VALUES ('x', 1, 1, 99)`,
	} {
		if exec(sql) == nil {
			t.Errorf("%s: expected an error, got nil", name)
		}
	}
}
