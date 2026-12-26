package moderation

import (
	"context"
	"encoding/json"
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
	stopped := httptest.NewServer(http.NotFoundHandler())
	stopped.Close()

	block := make(chan struct{})
	slowServer := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		<-block
	}))
	t.Cleanup(slowServer.Close)
	t.Cleanup(func() { close(block) })
	slow := New(slowServer.URL)
	slow.http.Timeout = 50 * time.Millisecond

	tests := []struct {
		name   string
		client *Client
		texts  []string
	}{
		{"service is down", New(stopped.URL), []string{"نص"}},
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

// Needs the real service: uvicorn main:app --port 8000
func TestCheckRealService(t *testing.T) {
	_ = godotenv.Load("../../../.env")
	url := os.Getenv("RAQEEB_URL")

	res, err := http.Get(url + "/health")
	if err != nil {
		t.Skip("ai-service is not running")
	}
	res.Body.Close()

	client := New(url)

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
