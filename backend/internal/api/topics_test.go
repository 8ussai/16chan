package api

import (
	"context"
	"encoding/json"
	"errors"
	"net/http"
	"net/http/httptest"
	"slices"
	"strings"
	"testing"

	"github.com/8ussai/16chan/backend/internal/store"
)

// fakeTopicStore replaces the database, so each test chooses what it returns.
type fakeTopicStore struct {
	topics []store.Topic
	err    error
}

func (f fakeTopicStore) ListTopics(ctx context.Context) ([]store.Topic, error) {
	return f.topics, f.err
}

func TestTopics(t *testing.T) {
	want := []store.Topic{
		{Slug: "football", Name: "كرة القدم", Description: "رياضة"},
		{Slug: "movies", Name: "الأفلام", Description: "ترفيه"},
	}

	req := httptest.NewRequest("GET", "/api/topics", nil)
	rec := httptest.NewRecorder()

	Topics(fakeTopicStore{topics: want})(rec, req)

	if rec.Code != http.StatusOK {
		t.Fatalf("expected 200, got %d", rec.Code)
	}
	if got := rec.Header().Get("Content-Type"); got != "application/json" {
		t.Errorf("expected Content-Type application/json, got %q", got)
	}
	if !strings.Contains(rec.Body.String(), `"slug":"football","name":"كرة القدم","description":"رياضة"`) {
		t.Errorf("unexpected JSON: %s", rec.Body.String())
	}

	var body struct {
		Topics []store.Topic `json:"topics"`
	}
	if err := json.Unmarshal(rec.Body.Bytes(), &body); err != nil {
		t.Fatal(err)
	}
	if !slices.Equal(body.Topics, want) {
		t.Errorf("expected %v, got %v", want, body.Topics)
	}
}

func TestTopicsStoreError(t *testing.T) {
	req := httptest.NewRequest("GET", "/api/topics", nil)
	rec := httptest.NewRecorder()

	Topics(fakeTopicStore{err: errors.New("db failed")})(rec, req)

	if rec.Code != http.StatusInternalServerError {
		t.Fatalf("expected 500, got %d", rec.Code)
	}
	if !strings.Contains(rec.Body.String(), `"error":"internal"`) {
		t.Errorf("expected the internal error, got %s", rec.Body.String())
	}
	if strings.Contains(rec.Body.String(), "db failed") {
		t.Error("the real error must not be sent to the visitor")
	}
}
