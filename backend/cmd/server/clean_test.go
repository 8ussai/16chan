package main

import (
	"context"
	"errors"
	"sync/atomic"
	"testing"
	"testing/synctest"
	"time"
)

// synctest uses a fake clock, so time.Sleep finishes right away.
func TestCleanImages(t *testing.T) {
	synctest.Test(t, func(t *testing.T) {
		ctx, stop := context.WithCancel(context.Background())
		defer stop()

		var count atomic.Int64
		go cleanImages(ctx, func(context.Context) (int64, error) {
			count.Add(1)
			return 0, errors.New("database is down") // an error must not stop the next times
		})

		synctest.Wait()
		if count.Load() != 1 {
			t.Errorf("expected to clean at the start, got %d times", count.Load())
		}
		time.Sleep(3 * cleanEvery)
		synctest.Wait()
		if count.Load() != 4 {
			t.Errorf("expected 4 times after 15 minutes, got %d", count.Load())
		}

		stop()
		time.Sleep(3 * cleanEvery)
		synctest.Wait()
		if count.Load() != 4 {
			t.Errorf("expected no cleaning after stopping, got %d times", count.Load())
		}
	})
}
