package api

import (
	"context"
	"errors"
	"fmt"
	"net/http"
	"net/http/httptest"
	"slices"
	"strings"
	"testing"
	"testing/synctest"
	"time"

	"github.com/8ussai/16chan/backend/internal/moderation"
	"github.com/8ussai/16chan/backend/internal/store"
)

// fakePostStore knows the topic "football" and thread 1, and remembers what was saved.
type fakePostStore struct {
	saved   []string
	images  store.PostImages
	saveErr error
}

func (f *fakePostStore) GetTopic(ctx context.Context, slug string) (store.Topic, error) {
	if slug != "football" {
		return store.Topic{}, store.ErrNotFound
	}
	return store.Topic{Slug: slug}, nil
}

func (f *fakePostStore) GetThread(ctx context.Context, id int64) (store.Thread, []store.Reply, error) {
	if id != 1 {
		return store.Thread{}, nil, store.ErrNotFound
	}
	return store.Thread{ID: id}, nil, nil
}

func (f *fakePostStore) CreateThread(ctx context.Context, slug, title, body string, images store.PostImages) (store.Thread, error) {
	if f.saveErr != nil {
		return store.Thread{}, f.saveErr
	}
	f.saved = append(f.saved, title, body)
	f.images = images
	return store.Thread{ID: 5, TopicSlug: slug, Title: title, Body: body}, nil
}

func (f *fakePostStore) CreateReply(ctx context.Context, threadID int64, body string, images store.PostImages) (store.Reply, error) {
	if f.saveErr != nil {
		return store.Reply{}, f.saveErr
	}
	f.saved = append(f.saved, body)
	f.images = images
	return store.Reply{ID: 9, ThreadID: threadID, Body: body}, nil
}

// fakeModerator rejects only the text "سيء", and remembers what it was asked about.
type fakeModerator struct {
	asked []string
	err   error
}

func (f *fakeModerator) Check(ctx context.Context, texts ...string) (moderation.Result, error) {
	f.asked = append(f.asked, texts...)
	if f.err != nil {
		return moderation.Result{}, f.err
	}
	if slices.Contains(texts, "سيء") {
		return moderation.Result{Labels: []string{"insult"}}, nil
	}
	return moderation.Result{Clean: true, Labels: []string{}}, nil
}

const (
	threadsURL = "/api/topics/football/threads"
	repliesURL = "/api/threads/1/replies"
)

// newPostRoutes has its own limiters, so every test starts without waiting.
func newPostRoutes(s *fakePostStore, m *fakeModerator) http.Handler {
	mux := http.NewServeMux()
	mux.HandleFunc("POST /api/topics/{slug}/threads", CreateThread(s, m, NewLimiter(time.Minute)))
	mux.HandleFunc("POST /api/threads/{id}/replies", CreateReply(s, m, NewLimiter(10*time.Second)))
	return mux
}

func sendPost(routes http.Handler, url, address, body string) *httptest.ResponseRecorder {
	req := httptest.NewRequest("POST", url, strings.NewReader(body))
	req.RemoteAddr = address
	rec := httptest.NewRecorder()
	routes.ServeHTTP(rec, req)
	return rec
}

func TestCreateThreadHandler(t *testing.T) {
	s, m := &fakePostStore{}, &fakeModerator{}
	rec := sendPost(newPostRoutes(s, m), threadsURL, "1.1.1.1:1000", `{"title":" عنوان ","body":"ن\u200bص"}`)

	if rec.Code != http.StatusCreated {
		t.Fatalf("expected 201, got %d: %s", rec.Code, rec.Body.String())
	}
	if !strings.Contains(rec.Body.String(), `"id":5,"topic_slug":"football","title":"عنوان","body":"نص"`) {
		t.Errorf("unexpected JSON: %s", rec.Body.String())
	}
	// Both the model and the database must get the cleaned texts.
	want := []string{"عنوان", "نص"}
	if !slices.Equal(m.asked, want) {
		t.Errorf("expected the moderator to check %q, got %q", want, m.asked)
	}
	if !slices.Equal(s.saved, want) {
		t.Errorf("expected %q to be saved, got %q", want, s.saved)
	}
}

func TestCreateReplyHandler(t *testing.T) {
	s, m := &fakePostStore{}, &fakeModerator{}
	rec := sendPost(newPostRoutes(s, m), repliesURL, "1.1.1.1:1000", `{"body":" ر\u200bد "}`)

	if rec.Code != http.StatusCreated {
		t.Fatalf("expected 201, got %d: %s", rec.Code, rec.Body.String())
	}
	if !strings.Contains(rec.Body.String(), `"id":9,"thread_id":1,"body":"رد"`) {
		t.Errorf("unexpected JSON: %s", rec.Body.String())
	}
	want := []string{"رد"}
	if !slices.Equal(m.asked, want) {
		t.Errorf("expected the moderator to check %q, got %q", want, m.asked)
	}
	if !slices.Equal(s.saved, want) {
		t.Errorf("expected %q to be saved, got %q", want, s.saved)
	}
}

func imageIDs(count int) []string {
	var ids []string
	for i := range count {
		ids = append(ids, fmt.Sprintf("3f0c8a52-6a0e-4a55-9d5e-0c1f5b1f7a%02d", i))
	}
	return ids
}

func threadWith(ids []string, position string) string {
	return `{"title":"عنوان",` + replyWith("نص", ids, position)[1:]
}

func replyWith(body string, ids []string, position string) string {
	return fmt.Sprintf(`{"body":"%s","image_ids":["%s"],"image_position":"%s"}`, body, strings.Join(ids, `","`), position)
}

func TestPostWithPictures(t *testing.T) {
	titleOnly := strings.Replace(threadWith(imageIDs(7), "left"), "نص", " ", 1)

	tests := []struct {
		name         string
		url          string
		body         string
		wantIDs      []string
		wantPosition string // empty means nil
		wantAsked    []string
	}{
		{"thread: text and 7 pictures", threadsURL, threadWith(imageIDs(7), "left"), imageIDs(7), "left", []string{"عنوان", "نص"}},
		{"thread: only pictures", threadsURL, titleOnly, imageIDs(7), "", []string{"عنوان"}},
		{"thread: position without pictures", threadsURL, `{"title":"عنوان","body":"نص","image_position":"middle"}`, nil, "", []string{"عنوان", "نص"}},
		{"reply: text and a picture", repliesURL, replyWith("رد", imageIDs(1), "bottom"), imageIDs(1), "bottom", []string{"رد"}},
		{"reply: only a picture", repliesURL, replyWith("", imageIDs(1), ""), imageIDs(1), "", nil},
	}

	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			s, m := &fakePostStore{}, &fakeModerator{}
			rec := sendPost(newPostRoutes(s, m), tt.url, "1.1.1.1:1000", tt.body)

			if rec.Code != http.StatusCreated {
				t.Fatalf("expected 201, got %d: %s", rec.Code, rec.Body.String())
			}
			if !slices.Equal(s.images.IDs, tt.wantIDs) {
				t.Errorf("expected the pictures %v, got %v", tt.wantIDs, s.images.IDs)
			}
			position := ""
			if s.images.Position != nil {
				position = *s.images.Position
			}
			if position != tt.wantPosition {
				t.Errorf("expected the position %q, got %q", tt.wantPosition, position)
			}
			if !slices.Equal(m.asked, tt.wantAsked) {
				t.Errorf("expected the model to check %q, got %q", tt.wantAsked, m.asked)
			}
		})
	}
}

func TestPostErrorsSaveNothing(t *testing.T) {
	const (
		goodThread = `{"title":"عنوان","body":"نص"}`
		goodReply  = `{"body":"رد"}`
	)
	down := errors.New("service is down")
	longTitle := strings.Repeat("ا", 101)
	longBody := strings.Repeat("ا", 2001)
	huge := `{"title":"عنوان","body":"نص` + strings.Repeat(" ", maxRequestSize) + `"}`

	tests := []struct {
		name      string
		url       string
		body      string
		modErr    error
		saveErr   error
		wantCode  int
		wantBody  string
		wantAsked bool // is the slow model used?
	}{
		{"thread: broken JSON", threadsURL, `{"title":`, nil, nil, 400, `{"error":"invalid_input","field":"body"}`, false},
		{"thread: request too big", threadsURL, huge, nil, nil, 400, `{"error":"invalid_input","field":"body"}`, false},
		{"thread: no title", threadsURL, `{"body":"نص"}`, nil, nil, 400, `{"error":"invalid_input","field":"title"}`, false},
		{"thread: long title", threadsURL, `{"title":"` + longTitle + `","body":"نص"}`, nil, nil, 400, `{"error":"invalid_input","field":"title"}`, false},
		{"thread: long body", threadsURL, `{"title":"عنوان","body":"` + longBody + `"}`, nil, nil, 400, `{"error":"invalid_input","field":"body"}`, false},
		{"thread: english title", threadsURL, `{"title":"hello","body":"نص"}`, nil, nil, 400, `{"error":"not_arabic","field":"title"}`, false},
		{"thread: english body", threadsURL, `{"title":"عنوان","body":"hello"}`, nil, nil, 400, `{"error":"not_arabic","field":"body"}`, false},
		{"thread: missing topic", "/api/topics/nope/threads", goodThread, nil, nil, 404, `{"error":"not_found"}`, false},
		{"thread: bad title", threadsURL, `{"title":"سيء","body":"نص"}`, nil, nil, 422, `{"error":"rejected","labels":["insult"]}`, true},
		{"thread: bad body", threadsURL, `{"title":"عنوان","body":"سيء"}`, nil, nil, 422, `{"error":"rejected","labels":["insult"]}`, true},
		{"thread: moderation down", threadsURL, goodThread, down, nil, 503, `{"error":"moderation_unavailable"}`, true},
		{"thread: topic hidden while checking", threadsURL, goodThread, nil, store.ErrNotFound, 404, `{"error":"not_found"}`, true},

		{"thread: 8 pictures", threadsURL, threadWith(imageIDs(8), "top"), nil, nil, 400, `{"error":"invalid_input","field":"image_ids"}`, false},
		{"thread: repeated picture", threadsURL, threadWith([]string{imageIDs(1)[0], strings.ToUpper(imageIDs(1)[0])}, "top"), nil, nil, 400, `{"error":"invalid_input","field":"image_ids"}`, false},
		{"thread: not an id", threadsURL, threadWith([]string{"abc"}, "top"), nil, nil, 400, `{"error":"invalid_input","field":"image_ids"}`, false},
		{"thread: no position", threadsURL, threadWith(imageIDs(1), ""), nil, nil, 400, `{"error":"invalid_input","field":"image_position"}`, false},
		{"thread: unknown position", threadsURL, threadWith(imageIDs(1), "middle"), nil, nil, 400, `{"error":"invalid_input","field":"image_position"}`, false},
		{"thread: no text and no pictures", threadsURL, `{"title":"عنوان","body":"","image_ids":[]}`, nil, nil, 400, `{"error":"invalid_input","field":"body"}`, false},
		{"thread: pictures without a title", threadsURL, `{"image_ids":["` + imageIDs(1)[0] + `"]}`, nil, nil, 400, `{"error":"invalid_input","field":"title"}`, false},
		{"thread: english text with a picture", threadsURL, `{"title":"عنوان","body":"hello","image_ids":["` + imageIDs(1)[0] + `"],"image_position":"top"}`, nil, nil, 400, `{"error":"not_arabic","field":"body"}`, false},
		{"thread: picture expired", threadsURL, threadWith(imageIDs(1), "top"), nil, store.ErrImageExpired, 400, `{"error":"image_expired","field":"image_ids"}`, true},

		{"reply: 2 pictures", repliesURL, replyWith("رد", imageIDs(2), "top"), nil, nil, 400, `{"error":"invalid_input","field":"image_ids"}`, false},
		{"reply: no position", repliesURL, replyWith("رد", imageIDs(1), ""), nil, nil, 400, `{"error":"invalid_input","field":"image_position"}`, false},
		{"reply: bad text with a picture", repliesURL, replyWith("سيء", imageIDs(1), "top"), nil, nil, 422, `{"error":"rejected","labels":["insult"]}`, true},
		{"reply: picture expired", repliesURL, replyWith("رد", imageIDs(1), "top"), nil, store.ErrImageExpired, 400, `{"error":"image_expired","field":"image_ids"}`, true},
		{"reply: bad id", "/api/threads/abc/replies", goodReply, nil, nil, 400, `{"error":"invalid_input","field":"id"}`, false},
		{"reply: broken JSON", repliesURL, `{"body":5}`, nil, nil, 400, `{"error":"invalid_input","field":"body"}`, false},
		{"reply: empty", repliesURL, `{"body":" \n "}`, nil, nil, 400, `{"error":"invalid_input","field":"body"}`, false},
		{"reply: long", repliesURL, `{"body":"` + longBody + `"}`, nil, nil, 400, `{"error":"invalid_input","field":"body"}`, false},
		{"reply: english", repliesURL, `{"body":"hello"}`, nil, nil, 400, `{"error":"not_arabic","field":"body"}`, false},
		{"reply: missing thread", "/api/threads/2/replies", goodReply, nil, nil, 404, `{"error":"not_found"}`, false},
		{"reply: bad text", repliesURL, `{"body":"سيء"}`, nil, nil, 422, `{"error":"rejected","labels":["insult"]}`, true},
		{"reply: moderation down", repliesURL, goodReply, down, nil, 503, `{"error":"moderation_unavailable"}`, true},
		{"reply: thread expired while checking", repliesURL, goodReply, nil, store.ErrNotFound, 404, `{"error":"not_found"}`, true},
	}

	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			s, m := &fakePostStore{saveErr: tt.saveErr}, &fakeModerator{err: tt.modErr}
			rec := sendPost(newPostRoutes(s, m), tt.url, "1.1.1.1:1000", tt.body)

			if rec.Code != tt.wantCode {
				t.Errorf("expected %d, got %d", tt.wantCode, rec.Code)
			}
			if got := strings.TrimSpace(rec.Body.String()); got != tt.wantBody {
				t.Errorf("expected %s, got %s", tt.wantBody, got)
			}
			if asked := len(m.asked) > 0; asked != tt.wantAsked {
				t.Errorf("expected the model to be used: %v, got %v", tt.wantAsked, asked)
			}
			if len(s.saved) != 0 {
				t.Errorf("expected nothing to be saved, got %q", s.saved)
			}
		})
	}
}

func TestPostRateLimit(t *testing.T) {
	tests := []struct {
		name      string
		url       string
		body      string
		wantRetry string
	}{
		{"thread", threadsURL, `{"title":"عنوان","body":"نص"}`, "60"},
		{"reply", repliesURL, `{"body":"رد"}`, "10"},
	}

	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			routes := newPostRoutes(&fakePostStore{}, &fakeModerator{})

			if rec := sendPost(routes, tt.url, "1.1.1.1:1000", tt.body); rec.Code != http.StatusCreated {
				t.Fatalf("first post: expected 201, got %d", rec.Code)
			}

			// Another port is still the same visitor.
			rec := sendPost(routes, tt.url, "1.1.1.1:2000", tt.body)
			if rec.Code != http.StatusTooManyRequests {
				t.Errorf("second post: expected 429, got %d", rec.Code)
			}
			if got := rec.Header().Get("Retry-After"); got != tt.wantRetry {
				t.Errorf("expected Retry-After %s, got %q", tt.wantRetry, got)
			}
			if got := strings.TrimSpace(rec.Body.String()); got != `{"error":"rate_limited"}` {
				t.Errorf("unexpected JSON: %s", got)
			}

			if rec := sendPost(routes, tt.url, "2.2.2.2:1000", tt.body); rec.Code != http.StatusCreated {
				t.Errorf("another visitor: expected 201, got %d", rec.Code)
			}
		})
	}
}

func TestRefusedThreadWaits10Seconds(t *testing.T) {
	const good = `{"title":"عنوان","body":"نص"}`
	down := errors.New("down")

	tests := []struct {
		name     string
		url      string
		body     string
		modErr   error
		saveErr  error
		wantCode int
	}{
		{"broken JSON", threadsURL, `{"title":`, nil, nil, 400},
		{"english", threadsURL, `{"title":"hello","body":"نص"}`, nil, nil, 400},
		{"no position", threadsURL, threadWith(imageIDs(1), ""), nil, nil, 400},
		{"missing topic", "/api/topics/nope/threads", good, nil, nil, 404},
		{"insult", threadsURL, `{"title":"سيء","body":"نص"}`, nil, nil, 422},
		{"picture expired", threadsURL, threadWith(imageIDs(1), "top"), nil, store.ErrImageExpired, 400},
		{"moderation down", threadsURL, good, down, nil, 503},
		{"database error", threadsURL, good, nil, down, 500},
	}

	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			synctest.Test(t, func(t *testing.T) {
				s, m := &fakePostStore{saveErr: tt.saveErr}, &fakeModerator{err: tt.modErr}
				routes := newPostRoutes(s, m)
				post := func(url, body string, wantCode int, wantRetry string) {
					t.Helper()
					rec := sendPost(routes, url, "1.1.1.1:1000", body)
					if got := rec.Header().Get("Retry-After"); rec.Code != wantCode || got != wantRetry {
						t.Errorf("expected %d and Retry-After %q, got %d and %q", wantCode, wantRetry, rec.Code, got)
					}
				}

				post(tt.url, tt.body, tt.wantCode, "")
				s.saveErr, m.err = nil, nil

				// Trying too early must not start the wait again.
				time.Sleep(4 * time.Second)
				post(threadsURL, good, 429, "6")
				time.Sleep(6 * time.Second)
				post(threadsURL, good, 201, "")
				post(threadsURL, good, 429, "60")
			})
		})
	}
}
