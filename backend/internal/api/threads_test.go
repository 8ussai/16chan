package api

import (
	"context"
	"encoding/json"
	"errors"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"github.com/8ussai/16chan/backend/internal/store"
)

type fakeThreadStore struct {
	hasMore bool
	listErr error
	getErr  error
	gotPage int
}

var testPosition = "left"

var testThread = store.Thread{
	ID:             1,
	TopicSlug:      "football",
	Title:          "عنوان",
	Body:           "نص",
	ReplyCount:     1,
	CreatedAt:      time.Date(2026, 12, 25, 10, 0, 0, 0, time.UTC),
	LastActivityAt: time.Date(2026, 12, 25, 12, 0, 0, 0, time.UTC),
	ExpiresAt:      time.Date(2026, 12, 27, 12, 0, 0, 0, time.UTC),
	ImagePosition:  &testPosition,
	Images:         []store.Image{{URL: "/api/images/abc", Width: 1200, Height: 800}},
}

const testThreadJSON = `{"id":1,"topic_slug":"football","title":"عنوان","body":"نص","reply_count":1,` +
	`"created_at":"2026-12-25T10:00:00Z","last_activity_at":"2026-12-25T12:00:00Z","expires_at":"2026-12-27T12:00:00Z",` +
	`"image_position":"left","images":[{"url":"/api/images/abc","width":1200,"height":800}]}`

func (f *fakeThreadStore) GetTopic(ctx context.Context, slug string) (store.Topic, error) {
	if slug != "football" {
		return store.Topic{}, store.ErrNotFound
	}
	return store.Topic{Slug: "football", Name: "كرة القدم", Description: "رياضة"}, nil
}

func (f *fakeThreadStore) ListThreads(ctx context.Context, slug string, page int) ([]store.Thread, bool, error) {
	f.gotPage = page
	return []store.Thread{testThread}, f.hasMore, f.listErr
}

func (f *fakeThreadStore) GetThread(ctx context.Context, id int64) (store.Thread, []store.Reply, error) {
	if f.getErr != nil {
		return store.Thread{}, nil, f.getErr
	}
	if id != 1 {
		return store.Thread{}, nil, store.ErrNotFound
	}
	return testThread, []store.Reply{{ID: 9, ThreadID: 1, Body: "رد", CreatedAt: testThread.LastActivityAt, Images: []store.Image{}}}, nil
}

func getThreads(s ThreadStore, url string) *httptest.ResponseRecorder {
	mux := http.NewServeMux()
	mux.HandleFunc("GET /api/topics/{slug}/threads", TopicThreads(s))
	mux.HandleFunc("GET /api/threads/{id}", GetThread(s))

	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, httptest.NewRequest("GET", url, nil))
	return rec
}

func TestTopicThreads(t *testing.T) {
	fake := &fakeThreadStore{hasMore: true}
	rec := getThreads(fake, "/api/topics/football/threads?page=2")

	if rec.Code != http.StatusOK {
		t.Fatalf("expected 200, got %d: %s", rec.Code, rec.Body.String())
	}
	if fake.gotPage != 2 {
		t.Errorf("expected the store to be asked for page 2, got %d", fake.gotPage)
	}

	var body struct {
		Topic   store.Topic       `json:"topic"`
		Threads []json.RawMessage `json:"threads"`
		Page    int               `json:"page"`
		HasMore bool              `json:"has_more"`
	}
	if err := json.Unmarshal(rec.Body.Bytes(), &body); err != nil {
		t.Fatal(err)
	}
	if body.Topic.Slug != "football" {
		t.Errorf("expected topic football, got %q", body.Topic.Slug)
	}
	if body.Page != 2 || !body.HasMore {
		t.Errorf("expected page 2 with has_more, got page %d, has_more %v", body.Page, body.HasMore)
	}
	if len(body.Threads) != 1 || string(body.Threads[0]) != testThreadJSON {
		t.Errorf("unexpected threads: %s", body.Threads)
	}
}

func TestTopicThreadsStartsAtPageOne(t *testing.T) {
	fake := &fakeThreadStore{}
	rec := getThreads(fake, "/api/topics/football/threads")

	if rec.Code != http.StatusOK {
		t.Fatalf("expected 200, got %d", rec.Code)
	}
	if fake.gotPage != 1 {
		t.Errorf("expected page 1, got %d", fake.gotPage)
	}
}

func TestGetThread(t *testing.T) {
	rec := getThreads(&fakeThreadStore{}, "/api/threads/1")

	if rec.Code != http.StatusOK {
		t.Fatalf("expected 200, got %d: %s", rec.Code, rec.Body.String())
	}
	want := `{"replies":[{"id":9,"thread_id":1,"body":"رد","created_at":"2026-12-25T12:00:00Z","image_position":null,"images":[]}],"thread":` + testThreadJSON + `}`
	if got := strings.TrimSpace(rec.Body.String()); got != want {
		t.Errorf("unexpected JSON:\n got %s\nwant %s", got, want)
	}
}

func TestThreadErrors(t *testing.T) {
	dbFailed := errors.New("db failed")

	tests := []struct {
		name     string
		store    fakeThreadStore
		url      string
		wantCode int
		wantBody string
	}{
		{"page is text", fakeThreadStore{}, "/api/topics/football/threads?page=abc", 400, `{"error":"invalid_input","field":"page"}`},
		{"page is zero", fakeThreadStore{}, "/api/topics/football/threads?page=0", 400, `{"error":"invalid_input","field":"page"}`},
		{"page is negative", fakeThreadStore{}, "/api/topics/football/threads?page=-1", 400, `{"error":"invalid_input","field":"page"}`},
		{"page is too big", fakeThreadStore{}, "/api/topics/football/threads?page=1001", 400, `{"error":"invalid_input","field":"page"}`},
		{"topic is missing", fakeThreadStore{}, "/api/topics/nope/threads", 404, `{"error":"not_found"}`},
		{"list fails", fakeThreadStore{listErr: dbFailed}, "/api/topics/football/threads", 500, `{"error":"internal"}`},
		{"id is text", fakeThreadStore{}, "/api/threads/abc", 400, `{"error":"invalid_input","field":"id"}`},
		{"id is zero", fakeThreadStore{}, "/api/threads/0", 400, `{"error":"invalid_input","field":"id"}`},
		{"id is too big", fakeThreadStore{}, "/api/threads/99999999999999999999", 400, `{"error":"invalid_input","field":"id"}`},
		{"thread is missing", fakeThreadStore{}, "/api/threads/2", 404, `{"error":"not_found"}`},
		{"get fails", fakeThreadStore{getErr: dbFailed}, "/api/threads/1", 500, `{"error":"internal"}`},
	}

	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			rec := getThreads(&tt.store, tt.url)

			if rec.Code != tt.wantCode {
				t.Errorf("expected %d, got %d", tt.wantCode, rec.Code)
			}
			if got := strings.TrimSpace(rec.Body.String()); got != tt.wantBody {
				t.Errorf("expected %s, got %s", tt.wantBody, got)
			}
		})
	}
}
