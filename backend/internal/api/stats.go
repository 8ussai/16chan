package api

import (
	"context"
	"net/http"
)

type StatsStore interface {
	CountPosts(ctx context.Context) (int64, error)
}

func Stats(s StatsStore) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		total, err := s.CountPosts(r.Context())
		if err != nil {
			writeStoreError(w, "count posts", err)
			return
		}
		writeJSON(w, http.StatusOK, map[string]int64{"total_posts": total})
	}
}
