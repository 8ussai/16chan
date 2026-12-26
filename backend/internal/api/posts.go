package api

import (
	"context"
	"encoding/json"
	"log"
	"math"
	"net"
	"net/http"
	"strconv"
	"time"

	"github.com/8ussai/16chan/backend/internal/moderation"
	"github.com/8ussai/16chan/backend/internal/store"
)

const (
	titleLimit     = 100
	bodyLimit      = 2000
	maxRequestSize = 32 * 1024
)

type NewThreadStore interface {
	GetTopic(ctx context.Context, slug string) (store.Topic, error)
	CreateThread(ctx context.Context, slug, title, body string) (store.Thread, error)
}

type ReplyStore interface {
	GetThread(ctx context.Context, id int64) (store.Thread, []store.Reply, error)
	CreateReply(ctx context.Context, threadID int64, body string) (store.Reply, error)
}

func CreateThread(s NewThreadStore, moderator moderation.Moderator, limiter *Limiter) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		if allowed, left := limiter.Allow(clientIP(r)); !allowed {
			writeRateLimited(w, left)
			return
		}

		var input struct {
			Title string `json:"title"`
			Body  string `json:"body"`
		}
		r.Body = http.MaxBytesReader(w, r.Body, maxRequestSize)
		if err := json.NewDecoder(r.Body).Decode(&input); err != nil {
			writeInvalid(w, "invalid_input", "body")
			return
		}

		title := cleanInput(input.Title)
		if err := checkText(title, titleLimit); err != nil {
			writeInvalid(w, err.Error(), "title")
			return
		}
		body := cleanInput(input.Body)
		if err := checkText(body, bodyLimit); err != nil {
			writeInvalid(w, err.Error(), "body")
			return
		}

		topic, err := s.GetTopic(r.Context(), r.PathValue("slug"))
		if err != nil {
			writeStoreError(w, "get topic", err)
			return
		}

		if !isClean(w, r, moderator, title, body) {
			return
		}

		thread, err := s.CreateThread(r.Context(), topic.Slug, title, body)
		if err != nil {
			writeStoreError(w, "create thread", err)
			return
		}
		writeJSON(w, http.StatusCreated, thread)
	}
}

func CreateReply(s ReplyStore, moderator moderation.Moderator, limiter *Limiter) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		id, err := strconv.ParseInt(r.PathValue("id"), 10, 64)
		if err != nil || id < 1 {
			writeInvalid(w, "invalid_input", "id")
			return
		}

		if allowed, left := limiter.Allow(clientIP(r)); !allowed {
			writeRateLimited(w, left)
			return
		}

		var input struct {
			Body string `json:"body"`
		}
		r.Body = http.MaxBytesReader(w, r.Body, maxRequestSize)
		if err := json.NewDecoder(r.Body).Decode(&input); err != nil {
			writeInvalid(w, "invalid_input", "body")
			return
		}

		body := cleanInput(input.Body)
		if err := checkText(body, bodyLimit); err != nil {
			writeInvalid(w, err.Error(), "body")
			return
		}

		// Check the thread before the model, because the model is slow.
		if _, _, err := s.GetThread(r.Context(), id); err != nil {
			writeStoreError(w, "get thread", err)
			return
		}

		if !isClean(w, r, moderator, body) {
			return
		}

		reply, err := s.CreateReply(r.Context(), id, body)
		if err != nil {
			writeStoreError(w, "create reply", err)
			return
		}
		writeJSON(w, http.StatusCreated, reply)
	}
}

// isClean asks RaqeebNet about the texts. If they can't be posted, it sends the error.
func isClean(w http.ResponseWriter, r *http.Request, moderator moderation.Moderator, texts ...string) bool {
	result, err := moderator.Check(r.Context(), texts...)
	if err != nil {
		log.Println("check text:", err)
		writeJSON(w, http.StatusServiceUnavailable, map[string]string{"error": "moderation_unavailable"})
		return false
	}
	if !result.Clean {
		writeJSON(w, http.StatusUnprocessableEntity, map[string]any{"error": "rejected", "labels": result.Labels})
		return false
	}
	return true
}

func writeRateLimited(w http.ResponseWriter, left time.Duration) {
	seconds := int(math.Ceil(left.Seconds()))
	w.Header().Set("Retry-After", strconv.Itoa(seconds))
	writeJSON(w, http.StatusTooManyRequests, map[string]string{"error": "rate_limited"})
}

// clientIP returns the address without the port, because the port changes on every connection.
func clientIP(r *http.Request) string {
	ip, _, err := net.SplitHostPort(r.RemoteAddr)
	if err != nil {
		return r.RemoteAddr
	}
	return ip
}
