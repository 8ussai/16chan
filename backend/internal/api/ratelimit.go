package api

import (
	"sync"
	"time"
)

type Limiter struct {
	mu        sync.Mutex
	lastPost  map[string]time.Time
	lastClean time.Time
	waitTime  time.Duration
}

func NewLimiter(waitTime time.Duration) *Limiter {
	return &Limiter{
		lastPost: make(map[string]time.Time),
		waitTime: waitTime,
	}
}

func (l *Limiter) Allow(ip string) (bool, time.Duration) {
	l.mu.Lock()
	defer l.mu.Unlock()

	now := time.Now()
	if now.Sub(l.lastClean) >= l.waitTime {
		l.clean(now)
	}

	if prev, ok := l.lastPost[ip]; ok {
		elapsed := now.Sub(prev)
		if elapsed < l.waitTime {
			return false, l.waitTime - elapsed
		}
	}

	l.lastPost[ip] = now
	return true, 0
}

// Refused makes the wait shorter, because the post was not published.
func (l *Limiter) Refused(ip string) {
	l.mu.Lock()
	defer l.mu.Unlock()
	l.lastPost[ip] = time.Now().Add(refusedWait - l.waitTime)
}

func (l *Limiter) clean(now time.Time) {
	for ip, last := range l.lastPost {
		if now.Sub(last) >= l.waitTime {
			delete(l.lastPost, ip)
		}
	}
	l.lastClean = now
}

const (
	refusedWait  = 10 * time.Second
	blockedWait  = 10 * time.Second
	maxUploads   = 30
	uploadPeriod = 10 * time.Minute
)

type UploadLimiter struct {
	mu        sync.Mutex
	uploads   map[string][]time.Time
	blocked   map[string]time.Time
	lastClean time.Time
}

func NewUploadLimiter() *UploadLimiter {
	return &UploadLimiter{
		uploads: make(map[string][]time.Time),
		blocked: make(map[string]time.Time),
	}
}

func (l *UploadLimiter) Allow(ip string) (bool, time.Duration) {
	l.mu.Lock()
	defer l.mu.Unlock()

	now := time.Now()
	if now.Sub(l.lastClean) >= uploadPeriod {
		l.clean(now)
	}

	if last, ok := l.blocked[ip]; ok && now.Sub(last) < blockedWait {
		return false, blockedWait - now.Sub(last)
	}

	recent := recentUploads(l.uploads[ip], now)
	if len(recent) >= maxUploads {
		return false, uploadPeriod - now.Sub(recent[0])
	}

	l.uploads[ip] = append(recent, now)
	return true, 0
}

func (l *UploadLimiter) Blocked(ip string) {
	l.mu.Lock()
	defer l.mu.Unlock()
	l.blocked[ip] = time.Now()
}

func (l *UploadLimiter) clean(now time.Time) {
	for ip, times := range l.uploads {
		if len(recentUploads(times, now)) == 0 {
			delete(l.uploads, ip)
		}
	}
	for ip, last := range l.blocked {
		if now.Sub(last) >= blockedWait {
			delete(l.blocked, ip)
		}
	}
	l.lastClean = now
}

func recentUploads(times []time.Time, now time.Time) []time.Time {
	for len(times) > 0 && now.Sub(times[0]) >= uploadPeriod {
		times = times[1:]
	}
	return times
}
