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

func (l *Limiter) clean(now time.Time) {
	for ip, last := range l.lastPost {
		if now.Sub(last) >= l.waitTime {
			delete(l.lastPost, ip)
		}
	}
	l.lastClean = now
}
