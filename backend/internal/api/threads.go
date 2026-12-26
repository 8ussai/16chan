package api

import (
	"context"
	"net/http"
	"strconv"

	"github.com/8ussai/16chan/backend/internal/store"
)

const maxPage = 1000

type ThreadStore interface {
	GetTopic(ctx context.Context, slug string) (store.Topic, error)
	ListThreads(ctx context.Context, slug string, page int) (threads []store.Thread, hasMore bool, err error)
	GetThread(ctx context.Context, id int64) (store.Thread, []store.Reply, error)
}

func TopicThreads(s ThreadStore) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		page := 1
		if text := r.URL.Query().Get("page"); text != "" {
			number, err := strconv.Atoi(text)
			if err != nil || number < 1 || number > maxPage {
				writeInvalid(w, "invalid_input", "page")
				return
			}
			page = number
		}

		topic, err := s.GetTopic(r.Context(), r.PathValue("slug"))
		if err != nil {
			writeStoreError(w, "get topic", err)
			return
		}

		threads, hasMore, err := s.ListThreads(r.Context(), topic.Slug, page)
		if err != nil {
			writeStoreError(w, "list threads", err)
			return
		}

		writeJSON(w, http.StatusOK, map[string]any{
			"topic":    topic,
			"threads":  threads,
			"page":     page,
			"has_more": hasMore,
		})
	}
}

func GetThread(s ThreadStore) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		id, err := strconv.ParseInt(r.PathValue("id"), 10, 64)
		if err != nil || id < 1 {
			writeInvalid(w, "invalid_input", "id")
			return
		}

		thread, replies, err := s.GetThread(r.Context(), id)
		if err != nil {
			writeStoreError(w, "get thread", err)
			return
		}

		writeJSON(w, http.StatusOK, map[string]any{"thread": thread, "replies": replies})
	}
}
