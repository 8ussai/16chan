package store

import (
	"bytes"
	"context"
	"testing"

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
