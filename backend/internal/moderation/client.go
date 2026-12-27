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

type ImageModerator interface {
	CheckImage(ctx context.Context, jpeg []byte) (bool, error)
}

type Client struct {
	url  string
	http *http.Client
}

func New(url string) *Client {
	return &Client{url: url, http: &http.Client{Timeout: timeout}}
}

func (c *Client) Check(ctx context.Context, texts ...string) (Result, error) {
	if len(texts) == 0 {
		return Result{}, errors.New("moderation: no texts to check")
	}

	body, err := json.Marshal(map[string][]string{"texts": texts})
	if err != nil {
		return Result{}, fmt.Errorf("moderation: %w", err)
	}

	var answer struct {
		Results []Result `json:"results"`
	}
	if err := c.post(ctx, "/moderate", "application/json", body, &answer); err != nil {
		return Result{}, err
	}
	if len(answer.Results) != len(texts) {
		return Result{}, fmt.Errorf("moderation: sent %d texts, got %d results", len(texts), len(answer.Results))
	}

	return combine(answer.Results), nil
}

func (c *Client) CheckImage(ctx context.Context, jpeg []byte) (bool, error) {
	var answer struct {
		Clean bool `json:"clean"`
	}
	if err := c.post(ctx, "/moderate-image", "image/jpeg", jpeg, &answer); err != nil {
		return false, err
	}
	return answer.Clean, nil
}

func (c *Client) post(ctx context.Context, path, contentType string, body []byte, answer any) error {
	req, err := http.NewRequestWithContext(ctx, "POST", c.url+path, bytes.NewReader(body))
	if err != nil {
		return fmt.Errorf("moderation: %w", err)
	}
	req.Header.Set("Content-Type", contentType)

	res, err := c.http.Do(req)
	if err != nil {
		return fmt.Errorf("moderation: %w", err)
	}
	defer res.Body.Close()

	if res.StatusCode != http.StatusOK {
		return fmt.Errorf("moderation: status %d", res.StatusCode)
	}
	if err := json.NewDecoder(res.Body).Decode(answer); err != nil {
		return fmt.Errorf("moderation: %w", err)
	}
	return nil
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
