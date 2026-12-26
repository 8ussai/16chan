package api

import (
	"context"
	"errors"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
)

type fakeStatsStore struct {
	total int64
	err   error
}

func (f fakeStatsStore) CountPosts(ctx context.Context) (int64, error) {
	return f.total, f.err
}

func TestStats(t *testing.T) {
	rec := httptest.NewRecorder()
	Stats(fakeStatsStore{total: 123})(rec, httptest.NewRequest("GET", "/api/stats", nil))

	if rec.Code != http.StatusOK {
		t.Fatalf("expected 200, got %d", rec.Code)
	}
	if got := strings.TrimSpace(rec.Body.String()); got != `{"total_posts":123}` {
		t.Errorf("unexpected JSON: %s", got)
	}
}

func TestStatsStoreError(t *testing.T) {
	rec := httptest.NewRecorder()
	Stats(fakeStatsStore{err: errors.New("db failed")})(rec, httptest.NewRequest("GET", "/api/stats", nil))

	if rec.Code != http.StatusInternalServerError {
		t.Fatalf("expected 500, got %d", rec.Code)
	}
	if got := strings.TrimSpace(rec.Body.String()); got != `{"error":"internal"}` {
		t.Errorf("unexpected JSON: %s", got)
	}
}
