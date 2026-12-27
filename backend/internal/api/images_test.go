package api

import (
	"bytes"
	"context"
	"errors"
	"image"
	"image/jpeg"
	"image/png"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"github.com/8ussai/16chan/backend/internal/store"
)

type fakeImageStore struct {
	saved         []byte
	width, height int
	err           error
}

func (f *fakeImageStore) SaveImage(ctx context.Context, data []byte, width, height int) (string, error) {
	if f.err != nil {
		return "", f.err
	}
	f.saved, f.width, f.height = data, width, height
	return "picture-id", nil
}

type fakeImageModerator struct {
	asked   []byte
	blocked bool
	err     error
}

func (f *fakeImageModerator) CheckImage(ctx context.Context, jpeg []byte) (bool, error) {
	f.asked = jpeg
	return f.err == nil && !f.blocked, f.err
}

func (f *fakeImageStore) GetImage(ctx context.Context, id string) ([]byte, error) {
	if f.err != nil {
		return nil, f.err
	}
	if id != imageIDs(1)[0] {
		return nil, store.ErrNotFound
	}
	return []byte("jpeg"), nil
}

func newJPEG(t *testing.T, width, height int) []byte {
	t.Helper()
	var file bytes.Buffer
	if err := jpeg.Encode(&file, image.NewGray(image.Rect(0, 0, width, height)), nil); err != nil {
		t.Fatal(err)
	}
	return file.Bytes()
}

func upload(handler http.Handler, body []byte) *httptest.ResponseRecorder {
	req := httptest.NewRequest("POST", "/api/images", bytes.NewReader(body))
	req.Header.Set("Content-Type", "image/jpeg")
	rec := httptest.NewRecorder()
	handler.ServeHTTP(rec, req)
	return rec
}

func TestUploadImage(t *testing.T) {
	s, m := &fakeImageStore{}, &fakeImageModerator{}

	// Hide a location inside the file, and more text after its end.
	picture := newJPEG(t, 2000, 30)
	location := "Exif\x00\x00my location"
	segment := append([]byte{0xff, 0xe1, 0, byte(len(location) + 2)}, location...)
	file := bytes.Join([][]byte{picture[:2], segment, picture[2:], []byte("hidden text")}, nil)

	rec := upload(UploadImage(s, m, NewUploadLimiter()), file)

	if rec.Code != http.StatusCreated {
		t.Fatalf("expected 201, got %d: %s", rec.Code, rec.Body.String())
	}
	if got := strings.TrimSpace(rec.Body.String()); got != `{"height":30,"id":"picture-id","width":2000}` {
		t.Errorf("unexpected JSON: %s", got)
	}
	if !bytes.Equal(s.saved, m.asked) {
		t.Error("the saved picture must be the same bytes that HayaNet checked")
	}
	if bytes.Contains(s.saved, []byte("location")) || bytes.Contains(s.saved, []byte("hidden")) {
		t.Error("the saved picture must not have anything hidden")
	}
	saved, err := jpeg.DecodeConfig(bytes.NewReader(s.saved))
	if err != nil || saved.Width != 2000 || saved.Height != 30 || s.width != 2000 || s.height != 30 {
		t.Errorf("expected a 2000x30 JPEG, got %dx%d, error %v", saved.Width, saved.Height, err)
	}
}

func TestUploadImageErrorsSaveNothing(t *testing.T) {
	good := newJPEG(t, 40, 30)
	var pngFile bytes.Buffer
	if err := png.Encode(&pngFile, image.NewGray(image.Rect(0, 0, 40, 30))); err != nil {
		t.Fatal(err)
	}
	// Only the header says 65535x65535, so decoding it would need gigabytes.
	huge := bytes.Clone(good)
	size := bytes.Index(huge, []byte{0xff, 0xc0}) + 5
	copy(huge[size:], []byte{0xff, 0xff, 0xff, 0xff})

	tests := []struct {
		name      string
		body      []byte
		blocked   bool
		modErr    error
		saveErr   error
		wantCode  int
		wantError string
		wantAsked bool // is the slow model used?
	}{
		{"empty", nil, false, nil, nil, 400, "invalid_image", false},
		{"not a picture", []byte("hello"), false, nil, nil, 400, "invalid_image", false},
		{"png", pngFile.Bytes(), false, nil, nil, 400, "invalid_image", false},
		{"half a file", good[:len(good)-20], false, nil, nil, 400, "invalid_image", false},
		{"too wide", newJPEG(t, 2001, 10), false, nil, nil, 400, "invalid_image", false},
		{"too tall", newJPEG(t, 10, 2001), false, nil, nil, 400, "invalid_image", false},
		{"huge size in a small file", huge, false, nil, nil, 400, "invalid_image", false},
		{"more than 2 MB", append(bytes.Clone(good), make([]byte, maxImageSize)...), false, nil, nil, 413, "image_too_large", false},
		{"blocked", good, true, nil, nil, 422, "image_rejected", true},
		{"HayaNet is down", good, false, errors.New("down"), nil, 503, "moderation_unavailable", true},
		{"database error", good, false, nil, errors.New("down"), 500, "internal", true},
	}

	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			s, m := &fakeImageStore{err: tt.saveErr}, &fakeImageModerator{blocked: tt.blocked, err: tt.modErr}
			rec := upload(UploadImage(s, m, NewUploadLimiter()), tt.body)

			if rec.Code != tt.wantCode {
				t.Errorf("expected %d, got %d", tt.wantCode, rec.Code)
			}
			if got := strings.TrimSpace(rec.Body.String()); got != `{"error":"`+tt.wantError+`"}` {
				t.Errorf("expected %s, got %s", tt.wantError, got)
			}
			if asked := m.asked != nil; asked != tt.wantAsked {
				t.Errorf("expected the model to be used: %v, got %v", tt.wantAsked, asked)
			}
			if s.saved != nil {
				t.Error("expected nothing to be saved")
			}
		})
	}
}

func TestUploadImageAcceptsExactly2MB(t *testing.T) {
	picture := newJPEG(t, 40, 30)
	file := append(picture, make([]byte, maxImageSize-len(picture))...)

	if rec := upload(UploadImage(&fakeImageStore{}, &fakeImageModerator{}, NewUploadLimiter()), file); rec.Code != http.StatusCreated {
		t.Errorf("expected 201, got %d: %s", rec.Code, rec.Body.String())
	}
}

func TestUploadImageWaitsAfterABlockedPicture(t *testing.T) {
	m := &fakeImageModerator{}
	handler := UploadImage(&fakeImageStore{}, m, NewUploadLimiter())
	picture := newJPEG(t, 40, 30)

	for i := range 7 {
		if rec := upload(handler, picture); rec.Code != http.StatusCreated {
			t.Fatalf("good picture %d: expected 201, got %d", i+1, rec.Code)
		}
	}

	m.blocked = true
	if rec := upload(handler, picture); rec.Code != http.StatusUnprocessableEntity {
		t.Fatalf("expected 422, got %d", rec.Code)
	}

	m.blocked = false
	rec := upload(handler, picture)
	if rec.Code != http.StatusTooManyRequests || rec.Header().Get("Retry-After") != "10" {
		t.Errorf("expected 429 and Retry-After 10, got %d and %q", rec.Code, rec.Header().Get("Retry-After"))
	}
	if got := strings.TrimSpace(rec.Body.String()); got != `{"error":"rate_limited"}` {
		t.Errorf("unexpected JSON: %s", got)
	}
}

func getImage(s ImageStore, id string) *httptest.ResponseRecorder {
	mux := http.NewServeMux()
	mux.HandleFunc("GET /api/images/{id}", GetImage(s))
	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, httptest.NewRequest("GET", "/api/images/"+id, nil))
	return rec
}

func TestGetImage(t *testing.T) {
	rec := getImage(&fakeImageStore{}, imageIDs(1)[0])

	if rec.Code != http.StatusOK || rec.Body.String() != "jpeg" {
		t.Fatalf("expected the picture, got %d: %s", rec.Code, rec.Body.String())
	}
	for name, want := range map[string]string{
		"Content-Type":           "image/jpeg",
		"Content-Length":         "4",
		"X-Content-Type-Options": "nosniff",
		"Cache-Control":          "private, max-age=3600",
	} {
		if got := rec.Header().Get(name); got != want {
			t.Errorf("expected %s %q, got %q", name, want, got)
		}
	}
}

func TestGetImageErrors(t *testing.T) {
	tests := []struct {
		name     string
		id       string
		err      error
		wantCode int
		wantBody string
	}{
		{"missing", imageIDs(2)[1], nil, 404, `{"error":"not_found"}`},
		{"not an id", "abc", nil, 404, `{"error":"not_found"}`},
		{"database error", imageIDs(1)[0], errors.New("down"), 500, `{"error":"internal"}`},
	}

	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			rec := getImage(&fakeImageStore{err: tt.err}, tt.id)

			if rec.Code != tt.wantCode {
				t.Errorf("expected %d, got %d", tt.wantCode, rec.Code)
			}
			if got := strings.TrimSpace(rec.Body.String()); got != tt.wantBody {
				t.Errorf("expected %s, got %s", tt.wantBody, got)
			}
			if got := rec.Header().Get("Cache-Control"); got != "" {
				t.Errorf("an error must not be cached, got %q", got)
			}
		})
	}
}
