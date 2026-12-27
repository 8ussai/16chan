package main

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"image"
	"image/jpeg"
	"net/http"
	"net/http/httptest"
	"os"
	"reflect"
	"strings"
	"testing"

	"github.com/jackc/pgx/v5/pgxpool"
	"github.com/joho/godotenv"

	"github.com/8ussai/16chan/backend/db"
	"github.com/8ussai/16chan/backend/internal/moderation"
	"github.com/8ussai/16chan/backend/internal/store"
)

const testSlug = "test-routes"

type fakeModerator struct {
	asked   []byte // the last picture
	blocked bool
	err     error
}

func (f *fakeModerator) Check(ctx context.Context, texts ...string) (moderation.Result, error) {
	return moderation.Result{Clean: true}, nil
}

func (f *fakeModerator) CheckImage(ctx context.Context, jpeg []byte) (bool, error) {
	f.asked = jpeg
	return f.err == nil && !f.blocked, f.err
}

// testSite is the real server with the real database. Only the models are fake.
type testSite struct {
	t        *testing.T
	pool     *pgxpool.Pool
	routes   http.Handler
	models   *fakeModerator
	visitors int
}

func newTestSite(t *testing.T) *testSite {
	t.Helper()
	ctx := context.Background()
	_ = godotenv.Load("../../../.env")

	pool, err := pgxpool.New(ctx, os.Getenv("DATABASE_URL"))
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(pool.Close)
	if err := db.Setup(ctx, pool); err != nil {
		t.Fatal(err)
	}

	// Deleting a post deletes its pictures too.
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
	if _, err := pool.Exec(ctx, `INSERT INTO topics (slug, name, description) VALUES ($1, 'اختبار', 'اختبار')`, testSlug); err != nil {
		t.Fatal(err)
	}

	models := &fakeModerator{}
	return &testSite{t: t, pool: pool, routes: newRoutes(pool, store.New(pool), models), models: models}
}

// send uses a new visitor every time, so nobody has to wait. It reads the JSON answer into answer.
func (s *testSite) send(method, url string, body []byte, wantCode int, answer any) *httptest.ResponseRecorder {
	s.t.Helper()
	s.visitors++
	req := httptest.NewRequest(method, url, bytes.NewReader(body))
	req.RemoteAddr = fmt.Sprintf("10.0.0.%d:1000", s.visitors)
	rec := httptest.NewRecorder()
	s.routes.ServeHTTP(rec, req)

	if rec.Code != wantCode {
		s.t.Fatalf("%s %s: expected %d, got %d: %s", method, url, wantCode, rec.Code, rec.Body.String())
	}
	if answer != nil {
		if err := json.Unmarshal(rec.Body.Bytes(), answer); err != nil {
			s.t.Fatal(err)
		}
	}
	return rec
}

// upload adds a picture with its own width, and deletes it after the test if it is not in a post.
func (s *testSite) upload(width int) string {
	s.t.Helper()
	var answer struct{ ID string }
	s.send("POST", "/api/images", testJPEG(s.t, width), 201, &answer)
	s.t.Cleanup(func() {
		if _, err := s.pool.Exec(context.Background(), `DELETE FROM images WHERE id = $1`, answer.ID); err != nil {
			s.t.Errorf("delete test image: %v", err)
		}
	})
	return answer.ID
}

func (s *testSite) count(sql string, args ...any) int {
	s.t.Helper()
	var count int
	if err := s.pool.QueryRow(context.Background(), sql, args...).Scan(&count); err != nil {
		s.t.Fatal(err)
	}
	return count
}

// testJPEG has a location hidden inside.
func testJPEG(t *testing.T, width int) []byte {
	t.Helper()
	var file bytes.Buffer
	if err := jpeg.Encode(&file, image.NewGray(image.Rect(0, 0, width, 30)), nil); err != nil {
		t.Fatal(err)
	}
	location := "Exif\x00\x00my location"
	segment := append([]byte{0xff, 0xe1, 0, byte(len(location) + 2)}, location...)
	return bytes.Join([][]byte{file.Bytes()[:2], segment, file.Bytes()[2:]}, nil)
}

func postJSON(title string, ids ...string) []byte {
	return fmt.Appendf(nil, `{"title":"%s","body":"نص","image_ids":["%s"],"image_position":"left"}`, title, strings.Join(ids, `","`))
}

func TestPicturesFromUploadToReading(t *testing.T) {
	site := newTestSite(t)
	threadsURL := "/api/topics/" + testSlug + "/threads"

	var ids []string
	var want []store.Image
	for i := range 7 {
		id := site.upload(40 + i)
		ids = append(ids, id)
		want = append(want, store.Image{URL: "/api/images/" + id, Width: 40 + i, Height: 30})
	}
	checked := site.models.asked // the last picture, as HayaNet got it
	site.send("GET", want[6].URL, nil, 404, nil)

	var thread store.Thread
	site.send("POST", threadsURL, postJSON("عنوان", ids...), 201, &thread)
	repliesURL := fmt.Sprintf("/api/threads/%d/replies", thread.ID)
	var reply store.Reply
	site.send("POST", repliesURL, fmt.Appendf(nil, `{"image_ids":["%s"]}`, site.upload(50)), 201, &reply)

	var list struct{ Threads []store.Thread }
	site.send("GET", threadsURL, nil, 200, &list)
	var page struct {
		Thread  store.Thread
		Replies []store.Reply
	}
	site.send("GET", fmt.Sprintf("/api/threads/%d", thread.ID), nil, 200, &page)

	if len(list.Threads) != 1 || len(page.Replies) != 1 {
		t.Fatalf("expected 1 thread and 1 reply, got %d and %d", len(list.Threads), len(page.Replies))
	}
	for name, got := range map[string]store.Thread{"new": thread, "in the list": list.Threads[0], "opened": page.Thread} {
		if !reflect.DeepEqual(got.Images, want) || got.ImagePosition == nil || *got.ImagePosition != "left" {
			t.Errorf("thread %s: unexpected pictures: %+v", name, got)
		}
	}
	if !reflect.DeepEqual(page.Replies[0], reply) || len(reply.Images) != 1 || reply.Images[0].Width != 50 {
		t.Errorf("unexpected reply: %+v", page.Replies[0])
	}

	shown := site.send("GET", want[6].URL, nil, 200, nil).Body.Bytes()
	if !bytes.Equal(shown, checked) {
		t.Error("visitors must get the same bytes that HayaNet checked")
	}
	if bytes.Contains(shown, []byte("location")) {
		t.Error("the picture must not have a location")
	}
}

func TestRefusedPicturesAreNotInTheDatabase(t *testing.T) {
	site := newTestSite(t)

	for i, tt := range []struct {
		name     string
		models   fakeModerator
		wantCode int
	}{
		{"blocked", fakeModerator{blocked: true}, 422},
		{"HayaNet is down", fakeModerator{err: errors.New("down")}, 503},
	} {
		*site.models = tt.models
		site.send("POST", "/api/images", testJPEG(t, 61+i), tt.wantCode, nil)
		if count := site.count(`SELECT count(*) FROM images WHERE data = $1`, site.models.asked); count != 0 {
			t.Errorf("%s: expected nothing in the database, got %d", tt.name, count)
		}
	}
}

func TestAPictureCanBePostedOnlyOnce(t *testing.T) {
	site := newTestSite(t)
	threadsURL := "/api/topics/" + testSlug + "/threads"
	used, unused := site.upload(40), site.upload(41)
	site.send("POST", threadsURL, postJSON("الأول", used), 201, nil)

	rec := site.send("POST", threadsURL, postJSON("الثاني", unused, used), 400, nil)

	if got := strings.TrimSpace(rec.Body.String()); got != `{"error":"image_expired","field":"image_ids"}` {
		t.Errorf("unexpected JSON: %s", got)
	}
	if count := site.count(`SELECT count(*) FROM threads th JOIN topics t ON t.id = th.topic_id WHERE t.slug = $1`, testSlug); count != 1 {
		t.Errorf("expected only the first thread, got %d", count)
	}
	site.send("POST", threadsURL, postJSON("الثالث", unused), 201, nil)
}
