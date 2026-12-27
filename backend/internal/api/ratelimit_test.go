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

func TestLimiterWaitsLessAfterARefusedPost(t *testing.T) {
	synctest.Test(t, func(t *testing.T) {
		limiter := NewLimiter(time.Minute)

		limiter.Allow("1.1.1.1")
		time.Sleep(3 * time.Second) // the model needs time to answer
		limiter.Refused("1.1.1.1")

		if allow, left := limiter.Allow("1.1.1.1"); allow || left != 10*time.Second {
			t.Errorf("expected to wait 10s, got %v and %v", allow, left)
		}
		time.Sleep(10 * time.Second)
		if allow, _ := limiter.Allow("1.1.1.1"); !allow {
			t.Error("expected no wait after 10s")
		}
		if allow, left := limiter.Allow("1.1.1.1"); allow || left != time.Minute {
			t.Errorf("the next post must start the full minute, got %v and %v", allow, left)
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

func TestUploadLimiterWaitsOnlyAfterABlockedPicture(t *testing.T) {
	synctest.Test(t, func(t *testing.T) {
		limiter := NewUploadLimiter()

		for i := range 7 {
			if allow, _ := limiter.Allow("1.1.1.1"); !allow {
				t.Fatalf("good picture %d must not wait", i+1)
			}
		}

		limiter.Blocked("1.1.1.1")
		time.Sleep(4 * time.Second)
		if allow, left := limiter.Allow("1.1.1.1"); allow || left != 6*time.Second {
			t.Errorf("expected to wait 6s more, got %v and %v", allow, left)
		}
		if allow, _ := limiter.Allow("2.2.2.2"); !allow {
			t.Error("another ip must not wait")
		}
		time.Sleep(6 * time.Second)
		if allow, _ := limiter.Allow("1.1.1.1"); !allow {
			t.Error("expected no wait after 10s")
		}
	})
}

func TestUploadLimiterAllows30In10Minutes(t *testing.T) {
	synctest.Test(t, func(t *testing.T) {
		limiter := NewUploadLimiter()

		for i := range maxUploads {
			if allow, _ := limiter.Allow("1.1.1.1"); !allow {
				t.Fatalf("upload %d must be allowed", i+1)
			}
			time.Sleep(time.Second)
		}

		// 30 seconds passed since the first one.
		if allow, left := limiter.Allow("1.1.1.1"); allow || left != uploadPeriod-30*time.Second {
			t.Errorf("expected to wait 9m30s, got %v and %v", allow, left)
		}
		time.Sleep(uploadPeriod - 30*time.Second)
		if allow, _ := limiter.Allow("1.1.1.1"); !allow {
			t.Error("expected a free place when the first upload is 10 minutes old")
		}
		if allow, left := limiter.Allow("1.1.1.1"); allow || left != time.Second {
			t.Errorf("expected only one free place, got %v and %v", allow, left)
		}
	})
}

func TestUploadLimiterForgetsOldIPs(t *testing.T) {
	synctest.Test(t, func(t *testing.T) {
		limiter := NewUploadLimiter()

		limiter.Allow("old")
		limiter.Blocked("old")
		time.Sleep(uploadPeriod)
		limiter.Allow("new")

		if len(limiter.uploads) != 1 || len(limiter.blocked) != 0 {
			t.Errorf("expected only the new ip, got %v and %v", limiter.uploads, limiter.blocked)
		}
	})
}
