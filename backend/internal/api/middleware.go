package api

import (
	"log"
	"net"
	"net/http"
	"runtime/debug"
	"time"
)

// statusRecorder remembers the status code, because http.ResponseWriter can't tell it.
type statusRecorder struct {
	http.ResponseWriter
	status int
}

func (s *statusRecorder) WriteHeader(status int) {
	s.status = status
	s.ResponseWriter.WriteHeader(status)
}

// LogRequests writes one line for each request. It never logs the text of a post or the IP.
func LogRequests(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		start := time.Now()
		recorder := &statusRecorder{ResponseWriter: w, status: http.StatusOK}

		next.ServeHTTP(recorder, r)

		log.Println(r.Method, r.URL.EscapedPath(), recorder.status, time.Since(start).Round(time.Millisecond))
	})
}

// RecoverPanic sends 500 when a handler panics, instead of closing the connection.
func RecoverPanic(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		defer func() {
			if err := recover(); err != nil {
				log.Printf("panic: %v\n%s", err, debug.Stack())
				writeJSON(w, http.StatusInternalServerError, map[string]string{"error": "internal"})
			}
		}()
		next.ServeHTTP(w, r)
	})
}

// RealIP reads the visitor's IP from X-Real-IP, but only if the request came from our proxy.
// Anyone can send this header, so trusting it from others would bypass the rate limit.
func RealIP(trustedProxy string, next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		realIP := net.ParseIP(r.Header.Get("X-Real-IP"))
		if trustedProxy != "" && clientIP(r) == trustedProxy && realIP != nil {
			r.RemoteAddr = realIP.String()
		}
		next.ServeHTTP(w, r)
	})
}
