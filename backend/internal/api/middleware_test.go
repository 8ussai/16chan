package api

import (
	"bytes"
	"log"
	"net/http"
	"net/http/httptest"
	"os"
	"strings"
	"testing"
)

// captureLogs returns everything that is logged during the test.
func captureLogs(t *testing.T) *bytes.Buffer {
	t.Helper()
	var logs bytes.Buffer
	log.SetOutput(&logs)
	t.Cleanup(func() { log.SetOutput(os.Stderr) })
	return &logs
}

func TestLogRequests(t *testing.T) {
	logs := captureLogs(t)
	routes := LogRequests(newPostRoutes(&fakePostStore{}, &fakeModerator{}))

	sendPost(routes, repliesURL, "1.2.3.4:1000", `{"body":"سيء"}`)

	line := logs.String()
	if !strings.Contains(line, "POST "+repliesURL+" 422") {
		t.Errorf("expected the method, path and status, got %q", line)
	}
	if strings.Contains(line, "سيء") {
		t.Errorf("the text of a post must not be logged, got %q", line)
	}
	if strings.Contains(line, "1.2.3.4") {
		t.Errorf("the IP must not be logged, got %q", line)
	}
}

func TestLogRequestsStaysOnOneLine(t *testing.T) {
	logs := captureLogs(t)
	handler := LogRequests(http.NotFoundHandler())

	handler.ServeHTTP(httptest.NewRecorder(), httptest.NewRequest("GET", "/api/%0Afake", nil))

	if got := strings.Count(logs.String(), "\n"); got != 1 {
		t.Errorf("a path must not add lines to the logs, got %q", logs.String())
	}
}

func TestRecoverPanic(t *testing.T) {
	logs := captureLogs(t)
	handler := LogRequests(RecoverPanic(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		panic("broken")
	})))

	rec := httptest.NewRecorder()
	handler.ServeHTTP(rec, httptest.NewRequest("GET", "/api/topics", nil))

	if rec.Code != http.StatusInternalServerError {
		t.Errorf("expected 500, got %d", rec.Code)
	}
	if got := strings.TrimSpace(rec.Body.String()); got != `{"error":"internal"}` {
		t.Errorf("unexpected JSON: %s", got)
	}
	if !strings.Contains(logs.String(), "panic: broken") || !strings.Contains(logs.String(), "/api/topics 500") {
		t.Errorf("expected the panic and the status in the logs, got %q", logs.String())
	}
}

func TestRealIP(t *testing.T) {
	const proxy = "172.28.0.10"

	tests := []struct {
		name    string
		trusted string
		address string
		header  string
		want    string
	}{
		{"from the proxy", proxy, "172.28.0.10:5000", "1.2.3.4", "1.2.3.4"},
		{"IPv6 visitor", proxy, "172.28.0.10:5000", "2001:db8::1", "2001:db8::1"},
		{"fake header from a visitor", proxy, "9.9.9.9:5000", "1.2.3.4", "9.9.9.9"},
		{"no proxy is trusted", "", "172.28.0.10:5000", "1.2.3.4", "172.28.0.10"},
		{"no header", proxy, "172.28.0.10:5000", "", "172.28.0.10"},
		{"not an IP", proxy, "172.28.0.10:5000", "hello", "172.28.0.10"},
	}

	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			var got string
			handler := RealIP(tt.trusted, http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
				got = clientIP(r)
			}))

			req := httptest.NewRequest("GET", "/", nil)
			req.RemoteAddr = tt.address
			req.Header.Set("X-Real-IP", tt.header)
			handler.ServeHTTP(httptest.NewRecorder(), req)

			if got != tt.want {
				t.Errorf("expected %s, got %s", tt.want, got)
			}
		})
	}
}
