package main

import (
	"context"
	"log"
	"net/http"
	"time"

	"github.com/jackc/pgx/v5/pgxpool"
	"github.com/joho/godotenv"

	"github.com/8ussai/16chan/backend/db"
	"github.com/8ussai/16chan/backend/internal/api"
	"github.com/8ussai/16chan/backend/internal/config"
	"github.com/8ussai/16chan/backend/internal/moderation"
	"github.com/8ussai/16chan/backend/internal/store"
)

func main() {
	if err := godotenv.Load("../.env"); err != nil {
		log.Println("no .env file")
	}

	cfg, err := config.Load()
	if err != nil {
		log.Fatal(err)
	}

	ctx := context.Background()

	pool, err := pgxpool.New(ctx, cfg.DatabaseURL)
	if err != nil {
		log.Fatal(err)
	}
	defer pool.Close()

	if err := db.Setup(ctx, pool); err != nil {
		log.Fatal(err)
	}

	st := store.New(pool)
	moderator := moderation.New(cfg.RaqeebURL)
	threadLimiter := api.NewLimiter(time.Minute)
	replyLimiter := api.NewLimiter(10 * time.Second)

	mux := http.NewServeMux()
	mux.HandleFunc("GET /api/health", api.Health(pool))
	mux.HandleFunc("GET /api/topics", api.Topics(st))
	mux.HandleFunc("GET /api/stats", api.Stats(st))
	mux.HandleFunc("GET /api/topics/{slug}/threads", api.TopicThreads(st))
	mux.HandleFunc("GET /api/threads/{id}", api.GetThread(st))
	mux.HandleFunc("POST /api/topics/{slug}/threads", api.CreateThread(st, moderator, threadLimiter))
	mux.HandleFunc("POST /api/threads/{id}/replies", api.CreateReply(st, moderator, replyLimiter))
	log.Fatal(http.ListenAndServe(":"+cfg.Port, mux))
}
