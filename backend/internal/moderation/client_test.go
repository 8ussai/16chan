package moderation

import (
	"bytes"
	"context"
	"encoding/json"
	"image"
	"image/color"
	"image/draw"
	"image/jpeg"
	"io"
	"net/http"
	"net/http/httptest"
	"os"
	"slices"
	"testing"
	"time"

	"github.com/joho/godotenv"
)

// newFakeService always gives the same answer.
func newFakeService(t *testing.T, status int, body string) *Client {
	t.Helper()
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.WriteHeader(status)
		w.Write([]byte(body))
	}))
	t.Cleanup(server.Close)
	return New(server.URL)
}

func newStoppedService() *Client {
	server := httptest.NewServer(http.NotFoundHandler())
	server.Close()
	return New(server.URL)
}

// newSlowService never answers before the client gives up.
func newSlowService(t *testing.T) *Client {
	t.Helper()
	block := make(chan struct{})
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		<-block
	}))
	t.Cleanup(server.Close)
	t.Cleanup(func() { close(block) })

	client := New(server.URL)
	client.http.Timeout = 50 * time.Millisecond
	return client
}

func TestCheckSendsTheTexts(t *testing.T) {
	var path string
	var got struct {
		Texts []string `json:"texts"`
	}
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		path = r.Method + " " + r.URL.Path
		json.NewDecoder(r.Body).Decode(&got)
		w.Write([]byte(`{"results":[{"clean":true,"labels":[]},{"clean":true,"labels":[]}]}`))
	}))
	defer server.Close()

	if _, err := New(server.URL).Check(context.Background(), "عنوان", "نص"); err != nil {
		t.Fatal(err)
	}
	if path != "POST /moderate" {
		t.Errorf("expected POST /moderate, got %s", path)
	}
	if !slices.Equal(got.Texts, []string{"عنوان", "نص"}) {
		t.Errorf("unexpected texts: %v", got.Texts)
	}
}

func TestCheckResults(t *testing.T) {
	tests := []struct {
		name       string
		body       string
		wantClean  bool
		wantLabels []string
	}{
		{"both clean", `{"results":[{"clean":true,"labels":[]},{"clean":true,"labels":[]}]}`, true, nil},
		{"title rejected", `{"results":[{"clean":false,"labels":["insult"]},{"clean":true,"labels":[]}]}`, false, []string{"insult"}},
		{"body rejected", `{"results":[{"clean":true,"labels":[]},{"clean":false,"labels":["insult"]}]}`, false, []string{"insult"}},
		{"same label once", `{"results":[{"clean":false,"labels":["insult"]},{"clean":false,"labels":["insult","obscenity"]}]}`, false, []string{"insult", "obscenity"}},
		{"missing clean is not clean", `{"results":[{},{}]}`, false, nil},
	}

	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			result, err := newFakeService(t, 200, tt.body).Check(context.Background(), "عنوان", "نص")
			if err != nil {
				t.Fatal(err)
			}
			if result.Clean != tt.wantClean {
				t.Errorf("expected clean %v, got %v", tt.wantClean, result.Clean)
			}
			if !slices.Equal(result.Labels, tt.wantLabels) {
				t.Errorf("expected labels %v, got %v", tt.wantLabels, result.Labels)
			}
		})
	}
}

func TestCheckErrorsAreNeverClean(t *testing.T) {
	stopped, slow := newStoppedService(), newSlowService(t)

	tests := []struct {
		name   string
		client *Client
		texts  []string
	}{
		{"service is down", stopped, []string{"نص"}},
		{"service is too slow", slow, []string{"نص"}},
		{"error status", newFakeService(t, 500, `{"results":[{"clean":true}]}`), []string{"نص"}},
		{"broken JSON", newFakeService(t, 200, `{"results":`), []string{"نص"}},
		{"missing result", newFakeService(t, 200, `{"results":[{"clean":true}]}`), []string{"عنوان", "نص"}},
		{"no texts", newFakeService(t, 200, `{"results":[]}`), nil},
	}

	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			result, err := tt.client.Check(context.Background(), tt.texts...)
			if err == nil {
				t.Error("expected an error, got nil")
			}
			if result.Clean {
				t.Error("an error must never be clean")
			}
		})
	}
}

func TestCheckImageSendsTheSameBytes(t *testing.T) {
	picture := []byte{0xff, 0xd8, 0x00, 0x0a, 0xff, 0xd9}
	var path, contentType string
	var got []byte
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		path = r.Method + " " + r.URL.Path
		contentType = r.Header.Get("Content-Type")
		got, _ = io.ReadAll(r.Body)
		w.Write([]byte(`{"clean":true}`))
	}))
	defer server.Close()

	if _, err := New(server.URL).CheckImage(context.Background(), picture); err != nil {
		t.Fatal(err)
	}
	if path != "POST /moderate-image" {
		t.Errorf("expected POST /moderate-image, got %s", path)
	}
	if contentType != "image/jpeg" {
		t.Errorf("expected image/jpeg, got %s", contentType)
	}
	if !bytes.Equal(got, picture) {
		t.Errorf("expected the same bytes, got %v", got)
	}
}

func TestCheckImageResults(t *testing.T) {
	tests := []struct {
		name string
		body string
		want bool
	}{
		{"clean", `{"clean":true}`, true},
		{"blocked", `{"clean":false}`, false},
		{"missing clean is not clean", `{}`, false},
	}

	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			clean, err := newFakeService(t, 200, tt.body).CheckImage(context.Background(), []byte("jpeg"))
			if err != nil {
				t.Fatal(err)
			}
			if clean != tt.want {
				t.Errorf("expected clean %v, got %v", tt.want, clean)
			}
		})
	}
}

func TestCheckImageErrorsAreNeverClean(t *testing.T) {
	tests := []struct {
		name   string
		client *Client
	}{
		{"service is down", newStoppedService()},
		{"service is too slow", newSlowService(t)},
		{"broken picture", newFakeService(t, 400, `{"detail":"invalid_image"}`)},
		{"error status", newFakeService(t, 500, `{"clean":true}`)},
		{"broken JSON", newFakeService(t, 200, `{"clean":true`)},
	}

	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			clean, err := tt.client.CheckImage(context.Background(), []byte("jpeg"))
			if err == nil {
				t.Error("expected an error, got nil")
			}
			if clean {
				t.Error("an error must never be clean")
			}
		})
	}
}

// newRealService needs the real service: uvicorn main:app --port 8000
func newRealService(t *testing.T) *Client {
	t.Helper()
	_ = godotenv.Load("../../../.env")
	url := os.Getenv("RAQEEB_URL")

	res, err := http.Get(url + "/health")
	if err != nil {
		t.Skip("ai-service is not running")
	}
	res.Body.Close()
	return New(url)
}

func TestCheckRealService(t *testing.T) {
	client := newRealService(t)

	clean, err := client.Check(context.Background(), "مباراة اليوم", "كانت المباراة ممتعة جدا")
	if err != nil {
		t.Fatal(err)
	}
	if !clean.Clean {
		t.Errorf("expected clean, got %v", clean.Labels)
	}

	insult, err := client.Check(context.Background(), "مباراة اليوم", "يا ابن الكلب يا شرموط")
	if err != nil {
		t.Fatal(err)
	}
	if insult.Clean || !slices.Contains(insult.Labels, "insult") {
		t.Errorf("expected an insult, got %+v", insult)
	}
}

func TestCheckImageRealService(t *testing.T) {
	client := newRealService(t)

	picture := image.NewRGBA(image.Rect(0, 0, 1200, 800))
	draw.Draw(picture, picture.Bounds(), image.NewUniform(color.RGBA{135, 206, 235, 255}), image.Point{}, draw.Src)
	var file bytes.Buffer
	if err := jpeg.Encode(&file, picture, nil); err != nil {
		t.Fatal(err)
	}

	clean, err := client.CheckImage(context.Background(), file.Bytes())
	if err != nil {
		t.Fatal(err)
	}
	if !clean {
		t.Error("expected a clean picture")
	}

	if clean, err := client.CheckImage(context.Background(), []byte("not a picture")); err == nil || clean {
		t.Errorf("expected an error for a broken picture, got clean %v", clean)
	}
}
