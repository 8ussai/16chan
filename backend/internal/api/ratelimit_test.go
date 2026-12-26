package api

import (
	"sync"
	"sync/atomic"
	"testing"
	"testing/synctest"
	"time"
)

// synctest uses a fake clock, so time.Sleep finishes right away.

func TestLimiterWaits(t *testing.T) {
	synctest.Test(t, func(t *testing.T) {
		limiter := NewLimiter(time.Minute)

		steps := []struct {
			name      string
			sleep     time.Duration
			ip        string
			wantAllow bool
			wantLeft  time.Duration
		}{
			{"first post", 0, "1.1.1.1", true, 0},
			{"right after", 0, "1.1.1.1", false, time.Minute},
			{"another ip", 0, "2.2.2.2", true, 0},
			{"after 20 seconds", 20 * time.Second, "1.1.1.1", false, 40 * time.Second},
			{"after 60 seconds", 40 * time.Second, "1.1.1.1", true, 0},
			{"right after again", 0, "1.1.1.1", false, time.Minute},
		}

		for _, step := range steps {
			time.Sleep(step.sleep)
			allow, left := limiter.Allow(step.ip)
			if allow != step.wantAllow || left != step.wantLeft {
				t.Errorf("%s: expected %v and %v left, got %v and %v",
					step.name, step.wantAllow, step.wantLeft, allow, left)
			}
		}
	})
}

func TestLimiterForgetsOldIPs(t *testing.T) {
	synctest.Test(t, func(t *testing.T) {
		limiter := NewLimiter(time.Minute)

		limiter.Allow("old")
		time.Sleep(30 * time.Second)
		limiter.Allow("recent")
		time.Sleep(30 * time.Second)
		limiter.Allow("new")

		if _, found := limiter.lastPost["old"]; found {
			t.Error("expected the old ip to be deleted")
		}
		if allow, left := limiter.Allow("recent"); allow || left != 30*time.Second {
			t.Errorf("expected the recent ip to wait 30s more, got %v and %v", allow, left)
		}
		if len(limiter.lastPost) != 2 {
			t.Errorf("expected 2 ips, got %d", len(limiter.lastPost))
		}
	})
}

func TestLimiterManyRequestsAtOnce(t *testing.T) {
	limiter := NewLimiter(time.Hour)

	var allowed atomic.Int64
	var wg sync.WaitGroup
	for range 100 {
		wg.Go(func() {
			if allow, _ := limiter.Allow("1.1.1.1"); allow {
				allowed.Add(1)
			}
		})
	}
	wg.Wait()

	if allowed.Load() != 1 {
		t.Errorf("expected 1 allowed post, got %d", allowed.Load())
	}
}
