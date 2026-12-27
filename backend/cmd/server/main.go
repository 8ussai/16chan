package main

import (
	"context"
	"log"
	"net"
	"net/http"
	"os/signal"
	"syscall"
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

	ctx, stop := signal.NotifyContext(context.Background(), syscall.SIGINT, syscall.SIGTERM)
	defer stop()

	if err := run(ctx); err != nil {
		log.Fatal(err)
	}
}

func run(ctx context.Context) error {
	cfg, err := config.Load()
	if err != nil {
		return err
	}

	pool, err := pgxpool.New(ctx, cfg.DatabaseURL)
	if err != nil {
		return err
	}
	defer pool.Close()

	if err := db.Setup(ctx, pool); err != nil {
		return err
	}

	st := store.New(pool)
	moderator := moderation.New(cfg.RaqeebURL)
	go cleanImages(ctx, st.DeleteOldImages)

	listener, err := net.Listen("tcp", ":"+cfg.Port)
	if err != nil {
		return err
	}
	log.Println("listening on port", cfg.Port)

	handler := api.LogRequests(api.RecoverPanic(api.RealIP(cfg.TrustedProxy, newRoutes(pool, st, moderator))))
	return serve(ctx, newServer(handler), listener)
}

type moderator interface {
	moderation.Moderator
	moderation.ImageModerator
}

func newRoutes(pool *pgxpool.Pool, st *store.Store, moderator moderator) http.Handler {
	threadLimiter := api.NewLimiter(time.Minute)
	replyLimiter := api.NewLimiter(10 * time.Second)
	uploadLimiter := api.NewUploadLimiter()

	mux := http.NewServeMux()
	mux.HandleFunc("GET /api/health", api.Health(pool))
	mux.HandleFunc("GET /api/topics", api.Topics(st))
	mux.HandleFunc("GET /api/stats", api.Stats(st))
	mux.HandleFunc("GET /api/topics/{slug}/threads", api.TopicThreads(st))
	mux.HandleFunc("GET /api/threads/{id}", api.GetThread(st))
	mux.HandleFunc("POST /api/topics/{slug}/threads", api.CreateThread(st, moderator, threadLimiter))
	mux.HandleFunc("POST /api/threads/{id}/replies", api.CreateReply(st, moderator, replyLimiter))
	mux.HandleFunc("GET /api/images/{id}", api.GetImage(st))
	mux.HandleFunc("POST /api/images", api.UploadImage(st, moderator, uploadLimiter))
	return mux
}
