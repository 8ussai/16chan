package store

import (
	"context"
	"testing"
	"time"
)

func TestCountPostsIncludesExpired(t *testing.T) {
	ctx := context.Background()
	pool := newTestPool(t)
	newTestTopic(t, pool)
	st := New(pool)

	before, err := st.CountPosts(ctx)
	if err != nil {
		t.Fatal(err)
	}

	addThread(t, pool, "active", time.Minute)
	expired := addThread(t, pool, "expired", 49*time.Hour)
	addReply(t, pool, expired, "رد")

	after, err := st.CountPosts(ctx)
	if err != nil {
		t.Fatal(err)
	}
	if added := after - before; added != 3 {
		t.Errorf("expected 3 more posts (2 threads and 1 reply), got %d", added)
	}
}
