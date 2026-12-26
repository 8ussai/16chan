package main

import (
	"context"
	"io"
	"net"
	"net/http"
	"testing"
	"time"
)

func TestServeFinishesOpenRequests(t *testing.T) {
	started := make(chan bool)
	finish := make(chan bool)
	server := newServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		started <- true
		<-finish
		w.Write([]byte("done"))
	}))

	listener, err := net.Listen("tcp", "127.0.0.1:0")
	if err != nil {
		t.Fatal(err)
	}
	url := "http://" + listener.Addr().String()

	ctx, stop := context.WithCancel(context.Background())
	defer stop()
	stopped := make(chan error, 1)
	go func() { stopped <- serve(ctx, server, listener) }()

	answer := make(chan string, 1)
	go func() {
		res, err := http.Get(url)
		if err != nil {
			answer <- err.Error()
			return
		}
		defer res.Body.Close()
		body, _ := io.ReadAll(res.Body)
		answer <- string(body)
	}()

	<-started
	stop()

	select {
	case <-stopped:
		t.Fatal("the server stopped before the request finished")
	case <-time.After(200 * time.Millisecond):
	}

	finish <- true
	if got := <-answer; got != "done" {
		t.Errorf("expected the open request to finish, got %q", got)
	}
	if err := <-stopped; err != nil {
		t.Errorf("expected no error, got %v", err)
	}
	if _, err := http.Get(url); err == nil {
		t.Error("a stopped server must not accept new requests")
	}
}
