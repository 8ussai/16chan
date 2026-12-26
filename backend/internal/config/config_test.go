package config

import "testing"

func TestLoad(t *testing.T) {
	t.Setenv("DATABASE_URL", "test-url")
	t.Setenv("PORT", "8080")
	t.Setenv("RAQEEB_URL", "test-raqeeb")
	t.Setenv("TRUSTED_PROXY", "172.28.0.10")

	cfg, err := Load()
	if err != nil {
		t.Fatalf("expected no error, got %v", err)
	}

	if cfg.DatabaseURL != "test-url" {
		t.Errorf("expected DatabaseURL test-url, got %q", cfg.DatabaseURL)
	}
	if cfg.Port != "8080" {
		t.Errorf("expected Port 8080, got %q", cfg.Port)
	}
	if cfg.RaqeebURL != "test-raqeeb" {
		t.Errorf("expected RaqeebURL test-raqeeb, got %q", cfg.RaqeebURL)
	}
	if cfg.TrustedProxy != "172.28.0.10" {
		t.Errorf("expected TrustedProxy 172.28.0.10, got %q", cfg.TrustedProxy)
	}
}

func TestLoadMissingDatabaseURL(t *testing.T) {
	t.Setenv("DATABASE_URL", "")

	_, err := Load()
	if err == nil {
		t.Fatal("expected an error, got nil")
	}

	if err.Error() != "DATABASE_URL is missing" {
		t.Errorf("expected a clear error, got %q", err.Error())
	}
}
