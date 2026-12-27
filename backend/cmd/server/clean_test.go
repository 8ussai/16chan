package main

import (
	"context"
	"errors"
	"testing"
	"testing/synctest"
	"time"
)

// synctest uses a fake clock, so time.Sleep finishes right away.
func TestCleanImages(t *testing.T) {
	synctest.Test(t, func(t *testing.T) {
		ctx, stop := context.WithCancel(context.Background())
		defer stop()

		count := 0
		go cleanImages(ctx, func(context.Context) (int64, error) {
			count++
			return 0, errors.New("database is down") // an error must not stop the next times
		})

		synctest.Wait()
		if count != 1 {
			t.Errorf("expected to clean at the start, got %d times", count)
		}
		time.Sleep(3 * cleanEvery)
		synctest.Wait()
		if count != 4 {
			t.Errorf("expected 4 times after 15 minutes, got %d", count)
		}

		stop()
		time.Sleep(3 * cleanEvery)
		synctest.Wait()
		if count != 4 {
			t.Errorf("expected no cleaning after stopping, got %d times", count)
		}
	})
}
