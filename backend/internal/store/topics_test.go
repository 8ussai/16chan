package store

import (
	"context"
	"os"
	"slices"
	"testing"

	"github.com/jackc/pgx/v5/pgxpool"
	"github.com/joho/godotenv"

	"github.com/8ussai/16chan/backend/db"
)

// newTestPool connects to the real database
func newTestPool(t *testing.T) *pgxpool.Pool {
	t.Helper()

	_ = godotenv.Load("../../../.env")

	databaseURL := os.Getenv("DATABASE_URL")
	if databaseURL == "" {
		t.Fatal("DATABASE_URL is missing")
	}

	pool, err := pgxpool.New(context.Background(), databaseURL)
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(pool.Close)
	return pool
}

func TestSetupTwiceMakesNoDuplicates(t *testing.T) {
	ctx := context.Background()
	pool := newTestPool(t)

	countTopics := func() int {
		t.Helper()
		var count int
		if err := pool.QueryRow(ctx, `SELECT count(*) FROM topics`).Scan(&count); err != nil {
			t.Fatal(err)
		}
		return count
	}

	if err := db.Setup(ctx, pool); err != nil {
		t.Fatalf("first setup: %v", err)
	}
	first := countTopics()
	if first == 0 {
		t.Fatal("expected topics after setup, got none")
	}

	if err := db.Setup(ctx, pool); err != nil {
		t.Fatalf("second setup: %v", err)
	}
	if second := countTopics(); second != first {
		t.Errorf("expected %d topics after the second setup, got %d", first, second)
	}
}

func TestListTopicsHidesInactive(t *testing.T) {
	ctx := context.Background()
	pool := newTestPool(t)

	if err := db.Setup(ctx, pool); err != nil {
		t.Fatal(err)
	}

	t.Cleanup(func() {
		_, err := pool.Exec(ctx, `DELETE FROM topics WHERE slug IN ('test-visible', 'test-hidden')`)
		if err != nil {
			t.Errorf("delete test topics: %v", err)
		}
	})
	_, err := pool.Exec(ctx, `
		INSERT INTO topics (slug, name, description, is_active) VALUES
			('test-visible', 'ظاهر', 'اختبار', TRUE),
			('test-hidden', 'مخفي', 'اختبار', FALSE)
		ON CONFLICT (slug) DO UPDATE SET is_active = EXCLUDED.is_active`)
	if err != nil {
		t.Fatal(err)
	}

	topics, err := New(pool).ListTopics(ctx)
	if err != nil {
		t.Fatal(err)
	}

	hasSlug := func(slug string) bool {
		return slices.ContainsFunc(topics, func(topic Topic) bool { return topic.Slug == slug })
	}
	if !hasSlug("test-visible") {
		t.Error("expected test-visible in the list")
	}
	if hasSlug("test-hidden") {
		t.Error("test-hidden must not be in the list")
	}
}
