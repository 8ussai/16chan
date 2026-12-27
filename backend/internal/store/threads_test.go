package store

import (
	"context"
	"errors"
	"fmt"
	"reflect"
	"slices"
	"testing"
	"time"

	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/8ussai/16chan/backend/db"
)

const testSlug = "test-threads"

func newTestTopic(t *testing.T, pool *pgxpool.Pool) {
	t.Helper()
	ctx := context.Background()

	if err := db.Setup(ctx, pool); err != nil {
		t.Fatal(err)
	}

	deleteTopic := func() {
		for _, sql := range []string{
			`DELETE FROM replies WHERE thread_id IN
				(SELECT th.id FROM threads th JOIN topics t ON t.id = th.topic_id WHERE t.slug = $1)`,
			`DELETE FROM threads WHERE topic_id IN (SELECT id FROM topics WHERE slug = $1)`,
			`DELETE FROM topics WHERE slug = $1`,
		} {
			if _, err := pool.Exec(ctx, sql, testSlug); err != nil {
				t.Errorf("delete test topic: %v", err)
			}
		}
	}
	deleteTopic()
	t.Cleanup(deleteTopic)

	_, err := pool.Exec(ctx, `INSERT INTO topics (slug, name, description) VALUES ($1, 'اختبار', 'اختبار')`, testSlug)
	if err != nil {
		t.Fatal(err)
	}
}

func addThread(t *testing.T, pool *pgxpool.Pool, title string, age time.Duration) int64 {
	t.Helper()
	var id int64
	err := pool.QueryRow(context.Background(), `
		INSERT INTO threads (topic_id, title, body, last_activity_at)
		SELECT id, $2, 'نص', now() - make_interval(secs => $3) FROM topics WHERE slug = $1
		RETURNING id`,
		testSlug, title, age.Seconds()).Scan(&id)
	if err != nil {
		t.Fatal(err)
	}
	return id
}

func addReply(t *testing.T, pool *pgxpool.Pool, threadID int64, body string) {
	t.Helper()
	_, err := pool.Exec(context.Background(),
		`INSERT INTO replies (thread_id, body) VALUES ($1, $2)`, threadID, body)
	if err != nil {
		t.Fatal(err)
	}
}

func titles(threads []Thread) []string {
	var list []string
	for _, thread := range threads {
		list = append(list, thread.Title)
	}
	return list
}

func TestThreadsExpireAfter48Hours(t *testing.T) {
	ctx := context.Background()
	pool := newTestPool(t)
	newTestTopic(t, pool)
	st := New(pool)

	active := addThread(t, pool, "47 hours", 47*time.Hour)
	expired := addThread(t, pool, "49 hours", 49*time.Hour)

	threads, _, err := st.ListThreads(ctx, testSlug, 1)
	if err != nil {
		t.Fatal(err)
	}
	if got := titles(threads); !slices.Equal(got, []string{"47 hours"}) {
		t.Errorf("expected only the 47 hours thread, got %v", got)
	}

	if _, _, err := st.GetThread(ctx, active); err != nil {
		t.Errorf("expected the 47 hours thread to open, got %v", err)
	}
	if _, _, err := st.GetThread(ctx, expired); !errors.Is(err, ErrNotFound) {
		t.Errorf("expected ErrNotFound for the 49 hours thread, got %v", err)
	}

	var count int
	if err := pool.QueryRow(ctx, `SELECT count(*) FROM threads WHERE id = $1`, expired).Scan(&count); err != nil {
		t.Fatal(err)
	}
	if count != 1 {
		t.Error("the expired thread must stay in the database")
	}
}

func TestListThreadsOrderAndPages(t *testing.T) {
	ctx := context.Background()
	pool := newTestPool(t)
	newTestTopic(t, pool)
	st := New(pool)

	var want []string
	for minutes := PageSize + 1; minutes >= 1; minutes-- {
		title := fmt.Sprintf("%d minutes", minutes)
		addThread(t, pool, title, time.Duration(minutes)*time.Minute)
		want = append([]string{title}, want...)
	}

	pages := []struct {
		page     int
		want     []string
		wantMore bool
	}{
		{1, want[:PageSize], true},
		{2, want[PageSize:], false},
		{3, nil, false},
	}
	for _, tt := range pages {
		threads, hasMore, err := st.ListThreads(ctx, testSlug, tt.page)
		if err != nil {
			t.Fatal(err)
		}
		if got := titles(threads); !slices.Equal(got, tt.want) {
			t.Errorf("page %d: expected %v, got %v", tt.page, tt.want, got)
		}
		if hasMore != tt.wantMore {
			t.Errorf("page %d: expected hasMore %v, got %v", tt.page, tt.wantMore, hasMore)
		}
		if threads == nil {
			t.Errorf("page %d: threads must not be nil, or the JSON is null instead of []", tt.page)
		}
	}
}

func TestListThreadsExactlyOnePage(t *testing.T) {
	pool := newTestPool(t)
	newTestTopic(t, pool)

	for range PageSize {
		addThread(t, pool, "موضوع", time.Minute)
	}

	threads, hasMore, err := New(pool).ListThreads(context.Background(), testSlug, 1)
	if err != nil {
		t.Fatal(err)
	}
	if len(threads) != PageSize || hasMore {
		t.Errorf("expected %d threads and no more, got %d, hasMore %v", PageSize, len(threads), hasMore)
	}
}

func TestGetThreadWithReplies(t *testing.T) {
	pool := newTestPool(t)
	newTestTopic(t, pool)

	id := addThread(t, pool, "العنوان", time.Hour)
	addReply(t, pool, id, "الأول")
	addReply(t, pool, id, "الثاني")

	thread, replies, err := New(pool).GetThread(context.Background(), id)
	if err != nil {
		t.Fatal(err)
	}

	if thread.ID != id || thread.TopicSlug != testSlug || thread.Title != "العنوان" || thread.Body != "نص" {
		t.Errorf("unexpected thread: %+v", thread)
	}
	if thread.ReplyCount != 2 {
		t.Errorf("expected 2 replies, got %d", thread.ReplyCount)
	}
	if got := thread.ExpiresAt.Sub(thread.LastActivityAt); got != 48*time.Hour {
		t.Errorf("expected the thread to expire 48h after its last activity, got %v", got)
	}
	if thread.CreatedAt.Location() != time.UTC {
		t.Errorf("expected UTC times, got %v", thread.CreatedAt.Location())
	}
	if len(replies) != 2 || replies[0].Body != "الأول" || replies[1].Body != "الثاني" {
		t.Errorf("expected the replies oldest first, got %+v", replies)
	}
}

func TestHiddenTopicHidesItsThreads(t *testing.T) {
	ctx := context.Background()
	pool := newTestPool(t)
	newTestTopic(t, pool)
	st := New(pool)
	id := addThread(t, pool, "موضوع", time.Minute)

	if _, err := st.GetTopic(ctx, testSlug); err != nil {
		t.Fatalf("expected the topic to be found, got %v", err)
	}

	if _, err := pool.Exec(ctx, `UPDATE topics SET is_active = FALSE WHERE slug = $1`, testSlug); err != nil {
		t.Fatal(err)
	}

	if _, err := st.GetTopic(ctx, testSlug); !errors.Is(err, ErrNotFound) {
		t.Errorf("expected ErrNotFound for the hidden topic, got %v", err)
	}
	if _, _, err := st.GetThread(ctx, id); !errors.Is(err, ErrNotFound) {
		t.Errorf("expected ErrNotFound for a thread in a hidden topic, got %v", err)
	}
}

func hideTestTopic(t *testing.T, pool *pgxpool.Pool) {
	t.Helper()
	_, err := pool.Exec(context.Background(), `UPDATE topics SET is_active = FALSE WHERE slug = $1`, testSlug)
	if err != nil {
		t.Fatal(err)
	}
}

// threadState reads a thread straight from the database, even if it is expired.
func threadState(t *testing.T, pool *pgxpool.Pool, id int64) (replies int, lastActivity time.Time) {
	t.Helper()
	err := pool.QueryRow(context.Background(), `
		SELECT (SELECT count(*) FROM replies WHERE thread_id = $1), last_activity_at
		FROM threads WHERE id = $1`, id).Scan(&replies, &lastActivity)
	if err != nil {
		t.Fatal(err)
	}
	return replies, lastActivity
}

func TestCreateThread(t *testing.T) {
	ctx := context.Background()
	pool := newTestPool(t)
	newTestTopic(t, pool)
	st := New(pool)

	created, err := st.CreateThread(ctx, testSlug, "العنوان", "النص", PostImages{})
	if err != nil {
		t.Fatal(err)
	}

	if created.TopicSlug != testSlug || created.Title != "العنوان" || created.Body != "النص" {
		t.Errorf("unexpected thread: %+v", created)
	}
	if got := created.ExpiresAt.Sub(created.LastActivityAt); got != 48*time.Hour {
		t.Errorf("expected the thread to expire after 48h, got %v", got)
	}

	saved, replies, err := st.GetThread(ctx, created.ID)
	if err != nil {
		t.Fatal(err)
	}
	if !reflect.DeepEqual(saved, created) {
		t.Errorf("the saved thread is different:\n got %+v\nwant %+v", saved, created)
	}
	if len(replies) != 0 {
		t.Errorf("expected no replies, got %d", len(replies))
	}
}

func TestCreateThreadRefused(t *testing.T) {
	ctx := context.Background()
	pool := newTestPool(t)
	newTestTopic(t, pool)
	st := New(pool)

	if _, err := st.CreateThread(ctx, "test-missing", "عنوان", "نص", PostImages{}); !errors.Is(err, ErrNotFound) {
		t.Errorf("missing topic: expected ErrNotFound, got %v", err)
	}

	hideTestTopic(t, pool)
	if _, err := st.CreateThread(ctx, testSlug, "عنوان", "نص", PostImages{}); !errors.Is(err, ErrNotFound) {
		t.Errorf("hidden topic: expected ErrNotFound, got %v", err)
	}

	var count int
	err := pool.QueryRow(ctx, `
		SELECT count(*) FROM threads th JOIN topics t ON t.id = th.topic_id WHERE t.slug = $1`,
		testSlug).Scan(&count)
	if err != nil {
		t.Fatal(err)
	}
	if count != 0 {
		t.Errorf("expected nothing to be saved, got %d threads", count)
	}
}

func TestCreateReplyExtendsTheThread(t *testing.T) {
	ctx := context.Background()
	pool := newTestPool(t)
	newTestTopic(t, pool)
	st := New(pool)

	id := addThread(t, pool, "47 hours", 47*time.Hour)
	other := addThread(t, pool, "other", time.Hour)
	_, otherBefore := threadState(t, pool, other)

	created, err := st.CreateReply(ctx, id, "رد", PostImages{})
	if err != nil {
		t.Fatal(err)
	}
	if created.ThreadID != id || created.Body != "رد" {
		t.Errorf("unexpected reply: %+v", created)
	}

	thread, replies, err := st.GetThread(ctx, id)
	if err != nil {
		t.Fatal(err)
	}
	if len(replies) != 1 || !reflect.DeepEqual(replies[0], created) {
		t.Errorf("expected only the new reply, got %+v", replies)
	}
	if !thread.LastActivityAt.Equal(created.CreatedAt) {
		t.Errorf("expected the last activity to be the reply at %v, got %v", created.CreatedAt, thread.LastActivityAt)
	}

	if _, otherAfter := threadState(t, pool, other); !otherAfter.Equal(otherBefore) {
		t.Error("a reply must not change other threads")
	}
}

func TestCreateReplyRefused(t *testing.T) {
	ctx := context.Background()
	pool := newTestPool(t)
	newTestTopic(t, pool)
	st := New(pool)

	active := addThread(t, pool, "active", time.Hour)
	expired := addThread(t, pool, "expired", 49*time.Hour)
	_, expiredBefore := threadState(t, pool, expired)

	if _, err := st.CreateReply(ctx, expired, "رد", PostImages{}); !errors.Is(err, ErrNotFound) {
		t.Errorf("expired thread: expected ErrNotFound, got %v", err)
	}
	replies, expiredAfter := threadState(t, pool, expired)
	if replies != 0 || !expiredAfter.Equal(expiredBefore) {
		t.Error("the expired thread must not change")
	}

	if _, err := st.CreateReply(ctx, 0, "رد", PostImages{}); !errors.Is(err, ErrNotFound) {
		t.Errorf("missing thread: expected ErrNotFound, got %v", err)
	}

	hideTestTopic(t, pool)
	if _, err := st.CreateReply(ctx, active, "رد", PostImages{}); !errors.Is(err, ErrNotFound) {
		t.Errorf("hidden topic: expected ErrNotFound, got %v", err)
	}
	if replies, _ := threadState(t, pool, active); replies != 0 {
		t.Error("a thread in a hidden topic must not get the reply")
	}
}

func TestCreateReplyUndoesTheUpdateWhenItFails(t *testing.T) {
	pool := newTestPool(t)
	newTestTopic(t, pool)

	id := addThread(t, pool, "thread", time.Hour)
	_, before := threadState(t, pool, id)

	// Postgres refuses \x00 in a text, so the insert fails after the update.
	if _, err := New(pool).CreateReply(context.Background(), id, "نص\x00", PostImages{}); err == nil {
		t.Fatal("expected an error, got nil")
	}

	if _, after := threadState(t, pool, id); !after.Equal(before) {
		t.Error("the last activity must not change when the reply is not saved")
	}
}
