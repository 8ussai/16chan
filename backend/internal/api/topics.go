package api

import (
	"context"
	"encoding/json"
	"log"
	"net/http"

	"github.com/8ussai/16chan/backend/internal/store"
)

type TopicStore interface {
	ListTopics(ctx context.Context) ([]store.Topic, error)
}

func Topics(s TopicStore) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "application/json")

		topics, err := s.ListTopics(r.Context())
		if err != nil {
			log.Println("list topics:", err)
			w.WriteHeader(http.StatusInternalServerError)
			json.NewEncoder(w).Encode(map[string]string{"error": "internal"})
			return
		}

		json.NewEncoder(w).Encode(map[string]any{"topics": topics})
	}
}
