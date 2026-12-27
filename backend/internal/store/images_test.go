package store

import (
	"bytes"
	"context"
	"errors"
	"reflect"
	"slices"
	"sync"
	"testing"
	"time"

	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/8ussai/16chan/backend/db"
)

func TestSaveImage(t *testing.T) {
	ctx := context.Background()
	pool := newTestPool(t)
	if err := db.Setup(ctx, pool); err != nil {
		t.Fatal(err)
	}

	picture := []byte{0xff, 0xd8, 0x00, 0xff, 0xd9}
	id, err := New(pool).SaveImage(ctx, picture, 1200, 800)
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() {
		if _, err := pool.Exec(ctx, `DELETE FROM images WHERE id = $1`, id); err != nil {
			t.Errorf("delete test image: %v", err)
		}
	})

	var data []byte
	var width, height int
	var unused bool
	err = pool.QueryRow(ctx, `
		SELECT data, width, height, thread_id IS NULL AND reply_id IS NULL
		FROM images WHERE id = $1`, id).Scan(&data, &width, &height, &unused)
	if err != nil {
		t.Fatal(err)
	}
	if !bytes.Equal(data, picture) {
		t.Errorf("expected the same bytes, got %v", data)
	}
	if width != 1200 || height != 800 {
		t.Errorf("expected 1200x800, got %dx%d", width, height)
	}
	if !unused {
		t.Error("a new picture must not be in a post")
	}
}

// addImages uploads pictures and deletes them after the test.
func addImages(t *testing.T, pool *pgxpool.Pool, count int) []string {
	t.Helper()
	ctx := context.Background()
	var ids []string
	for range count {
		id, err := New(pool).SaveImage(ctx, []byte("jpeg"), 40, 30)
		if err != nil {
			t.Fatal(err)
		}
		ids = append(ids, id)
	}
	t.Cleanup(func() {
		if _, err := pool.Exec(ctx, `DELETE FROM images WHERE id = ANY($1::uuid[])`, ids); err != nil {
			t.Errorf("delete test images: %v", err)
		}
	})
	return ids
}

// imagesOf returns the pictures of a post in order. The column is thread_id or reply_id.
func imagesOf(t *testing.T, pool *pgxpool.Pool, column string, postID int64) []string {
	t.Helper()
	var ids []string
	err := pool.QueryRow(context.Background(),
		`SELECT array_agg(id::text ORDER BY sort_order) FROM images WHERE `+column+` = $1`, postID).Scan(&ids)
	if err != nil {
		t.Fatal(err)
	}
	return ids
}

func countThreads(t *testing.T, pool *pgxpool.Pool) int {
	t.Helper()
	var count int
	err := pool.QueryRow(context.Background(), `
		SELECT count(*) FROM threads th JOIN topics t ON t.id = th.topic_id WHERE t.slug = $1`, testSlug).Scan(&count)
	if err != nil {
		t.Fatal(err)
	}
	return count
}

func TestPostsWithPictures(t *testing.T) {
	ctx := context.Background()
	pool := newTestPool(t)
	newTestTopic(t, pool)
	st := New(pool)

	ids := addImages(t, pool, 8)
	threadIDs, replyIDs := ids[:7], ids[7:]
	slices.Reverse(threadIDs) // the order the visitor chose, not the order of uploading
	left := "left"

	thread, err := st.CreateThread(ctx, testSlug, "عنوان", "نص", PostImages{IDs: threadIDs, Position: &left})
	if err != nil {
		t.Fatal(err)
	}
	reply, err := st.CreateReply(ctx, thread.ID, "", PostImages{IDs: replyIDs})
	if err != nil {
		t.Fatal(err)
	}

	if got := imagesOf(t, pool, "thread_id", thread.ID); !slices.Equal(got, threadIDs) {
		t.Errorf("thread: expected the pictures %v, got %v", threadIDs, got)
	}
	if got := imagesOf(t, pool, "reply_id", reply.ID); !slices.Equal(got, replyIDs) {
		t.Errorf("reply: expected the pictures %v, got %v", replyIDs, got)
	}

	var threadPosition, replyPosition *string
	err = pool.QueryRow(ctx, `
		SELECT th.image_position, r.image_position
		FROM threads th JOIN replies r ON r.thread_id = th.id WHERE th.id = $1`,
		thread.ID).Scan(&threadPosition, &replyPosition)
	if err != nil {
		t.Fatal(err)
	}
	if threadPosition == nil || *threadPosition != left || replyPosition != nil {
		t.Errorf("expected left and nil, got %v and %v", threadPosition, replyPosition)
	}
}

func TestReadPictures(t *testing.T) {
	ctx := context.Background()
	pool := newTestPool(t)
	newTestTopic(t, pool)
	st := New(pool)

	ids := addImages(t, pool, 4)
	image := func(i int) Image { return Image{URL: "/api/images/" + ids[i], Width: 40, Height: 30} }
	right := "right"

	two, err := st.CreateThread(ctx, testSlug, "صورتان", "نص", PostImages{IDs: []string{ids[1], ids[0]}, Position: &right})
	if err != nil {
		t.Fatal(err)
	}
	none, err := st.CreateThread(ctx, testSlug, "بلا صور", "نص", PostImages{})
	if err != nil {
		t.Fatal(err)
	}
	one, err := st.CreateThread(ctx, testSlug, "صورة", "", PostImages{IDs: []string{ids[2]}})
	if err != nil {
		t.Fatal(err)
	}
	pictureReply, err := st.CreateReply(ctx, one.ID, "", PostImages{IDs: []string{ids[3]}})
	if err != nil {
		t.Fatal(err)
	}
	textReply, err := st.CreateReply(ctx, one.ID, "رد", PostImages{})
	if err != nil {
		t.Fatal(err)
	}

	want := map[int64][]Image{two.ID: {image(1), image(0)}, none.ID: {}, one.ID: {image(2)}}
	threads, _, err := st.ListThreads(ctx, testSlug, 1)
	if err != nil {
		t.Fatal(err)
	}
	if len(threads) != 3 {
		t.Fatalf("expected 3 threads, got %d", len(threads))
	}
	for _, thread := range append(threads, two, none, one) {
		if !reflect.DeepEqual(thread.Images, want[thread.ID]) {
			t.Errorf("%s: expected %v, got %v", thread.Title, want[thread.ID], thread.Images)
		}
		if hasPosition := thread.ImagePosition != nil && *thread.ImagePosition == right; hasPosition != (thread.ID == two.ID) {
			t.Errorf("%s: unexpected position %v", thread.Title, thread.ImagePosition)
		}
	}

	_, replies, err := st.GetThread(ctx, one.ID)
	if err != nil {
		t.Fatal(err)
	}
	if !reflect.DeepEqual(pictureReply.Images, []Image{image(3)}) {
		t.Errorf("unexpected pictures of the reply: %v", pictureReply.Images)
	}
	if expected := []Reply{pictureReply, textReply}; !reflect.DeepEqual(replies, expected) {
		t.Errorf("the saved replies are different:\n got %+v\nwant %+v", replies, expected)
	}
}

func TestGetImageOnlyInActivePosts(t *testing.T) {
	ctx := context.Background()
	pool := newTestPool(t)
	newTestTopic(t, pool)
	st := New(pool)

	ids := addImages(t, pool, 3)
	inThread, inReply, unused := ids[0], ids[1], ids[2]
	thread, err := st.CreateThread(ctx, testSlug, "عنوان", "", PostImages{IDs: []string{inThread}})
	if err != nil {
		t.Fatal(err)
	}
	if _, err := st.CreateReply(ctx, thread.ID, "", PostImages{IDs: []string{inReply}}); err != nil {
		t.Fatal(err)
	}

	check := func(name, id string, wantFound bool) {
		t.Helper()
		data, err := st.GetImage(ctx, id)
		if wantFound && (err != nil || string(data) != "jpeg") {
			t.Errorf("%s: expected the picture, got %q and %v", name, data, err)
		}
		if !wantFound && !errors.Is(err, ErrNotFound) {
			t.Errorf("%s: expected ErrNotFound, got %v", name, err)
		}
	}
	setAge := func(age time.Duration) {
		t.Helper()
		_, err := pool.Exec(ctx, `UPDATE threads SET last_activity_at = now() - make_interval(secs => $2) WHERE id = $1`,
			thread.ID, age.Seconds())
		if err != nil {
			t.Fatal(err)
		}
	}

	check("not in a post", unused, false)
	check("missing", "00000000-0000-4000-8000-000000000000", false)
	setAge(47 * time.Hour)
	check("thread, 47 hours", inThread, true)
	check("reply, 47 hours", inReply, true)
	setAge(49 * time.Hour)
	check("thread, 49 hours", inThread, false)
	check("reply, 49 hours", inReply, false)
	setAge(time.Hour)
	hideTestTopic(t, pool)
	check("thread in a hidden topic", inThread, false)
	check("reply in a hidden topic", inReply, false)
}

func TestDeleteOldImages(t *testing.T) {
	ctx := context.Background()
	pool := newTestPool(t)
	newTestTopic(t, pool)
	st := New(pool)

	ids := addImages(t, pool, 7)
	exec := func(sql string, args ...any) {
		t.Helper()
		if _, err := pool.Exec(ctx, sql, args...); err != nil {
			t.Fatal(err)
		}
	}
	// A thread with a picture, and a reply with a picture.
	post := func(threadImage, replyImage string, age time.Duration) int64 {
		t.Helper()
		thread, err := st.CreateThread(ctx, testSlug, "عنوان", "", PostImages{IDs: []string{threadImage}})
		if err != nil {
			t.Fatal(err)
		}
		if _, err := st.CreateReply(ctx, thread.ID, "", PostImages{IDs: []string{replyImage}}); err != nil {
			t.Fatal(err)
		}
		exec(`UPDATE threads SET last_activity_at = now() - make_interval(secs => $2) WHERE id = $1`, thread.ID, age.Seconds())
		return thread.ID
	}

	active := post(ids[0], ids[1], 47*time.Hour)
	expired := post(ids[2], ids[3], 49*time.Hour)
	exec(`UPDATE images SET created_at = now() - interval '59 minutes' WHERE id = $1`, ids[4])
	exec(`UPDATE images SET created_at = now() - interval '61 minutes' WHERE id = $1`, ids[5])
	// Old pictures stay as long as their thread is active.
	exec(`UPDATE images SET created_at = now() - interval '5 days' WHERE thread_id = $1`, active)

	deleted, err := st.DeleteOldImages(ctx)
	if err != nil {
		t.Fatal(err)
	}
	if deleted < 3 {
		t.Errorf("expected at least 3 deleted pictures, got %d", deleted)
	}

	for i, tt := range []struct {
		name string
		stay bool
	}{
		{"active thread", true},
		{"reply in an active thread", true},
		{"expired thread", false},
		{"reply in an expired thread", false},
		{"unused for 59 minutes", true},
		{"unused for 61 minutes", false},
		{"just uploaded", true},
	} {
		var found bool
		if err := pool.QueryRow(ctx, `SELECT EXISTS (SELECT 1 FROM images WHERE id = $1)`, ids[i]).Scan(&found); err != nil {
			t.Fatal(err)
		}
		if found != tt.stay {
			t.Errorf("%s: expected the picture to stay: %v, got %v", tt.name, tt.stay, found)
		}
	}

	// The statistics count the expired posts, so they must stay.
	if replies, _ := threadState(t, pool, expired); replies != 1 {
		t.Errorf("expected the expired thread to keep its reply, got %d", replies)
	}
}

func TestExpiredPicturesSaveNothing(t *testing.T) {
	ctx := context.Background()
	pool := newTestPool(t)
	newTestTopic(t, pool)
	st := New(pool)

	ids := addImages(t, pool, 2)
	used, unused := ids[0], ids[1]
	first, err := st.CreateThread(ctx, testSlug, "الأول", "", PostImages{IDs: []string{used}})
	if err != nil {
		t.Fatal(err)
	}
	old := addThread(t, pool, "old", time.Hour)
	_, before := threadState(t, pool, old)

	for name, bad := range map[string]string{
		"already used": used,
		"deleted":      "00000000-0000-4000-8000-000000000000",
	} {
		images := PostImages{IDs: []string{unused, bad}}
		if _, err := st.CreateThread(ctx, testSlug, "عنوان", "", images); !errors.Is(err, ErrImageExpired) {
			t.Errorf("%s, thread: expected ErrImageExpired, got %v", name, err)
		}
		if _, err := st.CreateReply(ctx, old, "", images); !errors.Is(err, ErrImageExpired) {
			t.Errorf("%s, reply: expected ErrImageExpired, got %v", name, err)
		}
	}

	if count := countThreads(t, pool); count != 2 {
		t.Errorf("expected only the 2 good threads, got %d", count)
	}
	if replies, after := threadState(t, pool, old); replies != 0 || !after.Equal(before) {
		t.Error("the refused reply must not be saved or extend the thread")
	}
	if got := imagesOf(t, pool, "thread_id", first.ID); !slices.Equal(got, []string{used}) {
		t.Errorf("the first thread must keep its picture, got %v", got)
	}
	// The good picture is still free, so the visitor can post it again.
	if _, err := st.CreateReply(ctx, old, "", PostImages{IDs: []string{unused}}); err != nil {
		t.Errorf("expected the unused picture to work, got %v", err)
	}
}

func TestTwoPostsAtOnceCantShareAPicture(t *testing.T) {
	pool := newTestPool(t)
	newTestTopic(t, pool)
	images := PostImages{IDs: addImages(t, pool, 1)}

	errs := make([]error, 8)
	var wg sync.WaitGroup
	for i := range errs {
		wg.Go(func() {
			_, errs[i] = New(pool).CreateThread(context.Background(), testSlug, "عنوان", "", images)
		})
	}
	wg.Wait()

	saved := 0
	for _, err := range errs {
		if err == nil {
			saved++
		} else if !errors.Is(err, ErrImageExpired) {
			t.Errorf("expected ErrImageExpired, got %v", err)
		}
	}
	if count := countThreads(t, pool); saved != 1 || count != 1 {
		t.Errorf("expected exactly 1 thread, got %d saved and %d in the database", saved, count)
	}
}
