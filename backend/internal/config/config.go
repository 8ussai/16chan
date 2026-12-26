package config

import (
	"errors"
	"os"
)

type Config struct {
	DatabaseURL  string
	Port         string
	RaqeebURL    string
	TrustedProxy string // the IP of our proxy, empty when there is none
}

func Load() (Config, error) {
	cfg := Config{
		DatabaseURL:  os.Getenv("DATABASE_URL"),
		Port:         os.Getenv("PORT"),
		RaqeebURL:    os.Getenv("RAQEEB_URL"),
		TrustedProxy: os.Getenv("TRUSTED_PROXY"),
	}

	if cfg.DatabaseURL == "" {
		return Config{}, errors.New("DATABASE_URL is missing")
	}

	return cfg, nil
}
