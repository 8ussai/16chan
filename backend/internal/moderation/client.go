package moderation

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"net/http"
	"time"
)

const timeout = 10 * time.Second

type Result struct {
	Clean  bool     `json:"clean"`
	Labels []string `json:"labels"`
}

type Moderator interface {
	Check(ctx context.Context, texts ...string) (Result, error)
}

type Client struct {
	url  string
	http *http.Client
}

func New(url string) *Client {
	return &Client{url: url, http: &http.Client{Timeout: timeout}}
}

// Check is clean only if every text is clean.
// If there is an error, the post must not be allowed.
func (c *Client) Check(ctx context.Context, texts ...string) (Result, error) {
	if len(texts) == 0 {
		return Result{}, errors.New("moderation: no texts to check")
	}

	body, err := json.Marshal(map[string][]string{"texts": texts})
	if err != nil {
		return Result{}, fmt.Errorf("moderation: %w", err)
	}

	req, err := http.NewRequestWithContext(ctx, "POST", c.url+"/moderate", bytes.NewReader(body))
	if err != nil {
		return Result{}, fmt.Errorf("moderation: %w", err)
	}
	req.Header.Set("Content-Type", "application/json")

	res, err := c.http.Do(req)
	if err != nil {
		return Result{}, fmt.Errorf("moderation: %w", err)
	}
	defer res.Body.Close()

	if res.StatusCode != http.StatusOK {
		return Result{}, fmt.Errorf("moderation: status %d", res.StatusCode)
	}

	var answer struct {
		Results []Result `json:"results"`
	}
	if err := json.NewDecoder(res.Body).Decode(&answer); err != nil {
		return Result{}, fmt.Errorf("moderation: %w", err)
	}
	if len(answer.Results) != len(texts) {
		return Result{}, fmt.Errorf("moderation: sent %d texts, got %d results", len(texts), len(answer.Results))
	}

	return combine(answer.Results), nil
}

func combine(results []Result) Result {
	all := Result{Clean: true, Labels: []string{}}
	seen := map[string]bool{}

	for _, result := range results {
		if !result.Clean {
			all.Clean = false
		}
		for _, label := range result.Labels {
			if !seen[label] {
				seen[label] = true
				all.Labels = append(all.Labels, label)
			}
		}
	}
	return all
}
