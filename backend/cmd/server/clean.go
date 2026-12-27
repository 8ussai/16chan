package main

import (
	"context"
	"log"
	"time"
)

const cleanEvery = 5 * time.Minute

// cleanImages deletes the old pictures now and every 5 minutes, until ctx is cancelled.
func cleanImages(ctx context.Context, deleteOld func(context.Context) (int64, error)) {
	ticker := time.NewTicker(cleanEvery)
	defer ticker.Stop()

	for {
		count, err := deleteOld(ctx)
		if err != nil && ctx.Err() == nil {
			log.Println("delete old images:", err)
		}
		if count > 0 {
			log.Println("deleted old images:", count)
		}

		select {
		case <-ctx.Done():
			return
		case <-ticker.C:
		}
	}
}
