package api

import (
	"context"
	"encoding/json"
	"log"
	"math"
	"net"
	"net/http"
	"slices"
	"strconv"
	"time"

	"github.com/8ussai/16chan/backend/internal/moderation"
	"github.com/8ussai/16chan/backend/internal/store"
)

const (
	titleLimit     = 100
	bodyLimit      = 2000
	maxRequestSize = 32 * 1024

	maxThreadImages = 7
	maxReplyImages  = 1
)

type NewThreadStore interface {
	GetTopic(ctx context.Context, slug string) (store.Topic, error)
	CreateThread(ctx context.Context, slug, title, body string, images store.PostImages) (store.Thread, error)
}

type ReplyStore interface {
	GetThread(ctx context.Context, id int64) (store.Thread, []store.Reply, error)
	CreateReply(ctx context.Context, threadID int64, body string, images store.PostImages) (store.Reply, error)
}

type postInput struct {
	Body          string   `json:"body"`
	ImageIDs      []string `json:"image_ids"`
	ImagePosition string   `json:"image_position"`
}

func CreateThread(s NewThreadStore, moderator moderation.Moderator, limiter *Limiter) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		ip := clientIP(r)
		if allowed, left := limiter.Allow(ip); !allowed {
			writeRateLimited(w, left)
			return
		}
		published := false
		defer func() {
			if !published {
				limiter.Refused(ip)
			}
		}()

		var input struct {
			Title string `json:"title"`
			postInput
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
		body, images, ok := checkPost(w, input.postInput, maxThreadImages)
		if !ok {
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

		thread, err := s.CreateThread(r.Context(), topic.Slug, title, body, images)
		if err != nil {
			writeStoreError(w, "create thread", err)
			return
		}
		published = true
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

		var input postInput
		r.Body = http.MaxBytesReader(w, r.Body, maxRequestSize)
		if err := json.NewDecoder(r.Body).Decode(&input); err != nil {
			writeInvalid(w, "invalid_input", "body")
			return
		}

		body, images, ok := checkPost(w, input, maxReplyImages)
		if !ok {
			return
		}

		if _, _, err := s.GetThread(r.Context(), id); err != nil {
			writeStoreError(w, "get thread", err)
			return
		}

		if !isClean(w, r, moderator, body) {
			return
		}

		reply, err := s.CreateReply(r.Context(), id, body, images)
		if err != nil {
			writeStoreError(w, "create reply", err)
			return
		}
		writeJSON(w, http.StatusCreated, reply)
	}
}

// checkPost cleans the text and checks the pictures of a post. If something is wrong, it sends the error.
func checkPost(w http.ResponseWriter, input postInput, maxImages int) (string, store.PostImages, bool) {
	ids, err := checkImageIDs(input.ImageIDs, maxImages)
	if err != nil {
		writeInvalid(w, err.Error(), "image_ids")
		return "", store.PostImages{}, false
	}
	images := store.PostImages{IDs: ids}

	body := cleanInput(input.Body)
	if body == "" && len(ids) > 0 {
		return body, images, true
	}
	if err := checkText(body, bodyLimit); err != nil {
		writeInvalid(w, err.Error(), "body")
		return "", store.PostImages{}, false
	}

	if len(ids) > 0 {
		if !slices.Contains(imagePositions, input.ImagePosition) {
			writeInvalid(w, "invalid_input", "image_position")
			return "", store.PostImages{}, false
		}
		images.Position = &input.ImagePosition
	}
	return body, images, true
}

func isClean(w http.ResponseWriter, r *http.Request, moderator moderation.Moderator, texts ...string) bool {
	texts = slices.DeleteFunc(texts, func(text string) bool { return text == "" })
	if len(texts) == 0 {
		return true
	}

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
