package config

import (
	"errors"
	"os"
)

type Config struct {
	DatabaseURL string
	Port        string
	RaqeebURL   string
}

func Load() (Config, error) {
	cfg := Config{
		DatabaseURL: os.Getenv("DATABASE_URL"),
		Port:        os.Getenv("PORT"),
		RaqeebURL:   os.Getenv("RAQEEB_URL"),
	}

	if cfg.DatabaseURL == "" {
		return Config{}, errors.New("DATABASE_URL is missing")
	}

	return cfg, nil
}
