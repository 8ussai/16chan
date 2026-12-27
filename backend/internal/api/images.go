package api

import (
	"bytes"
	"context"
	"errors"
	"image/jpeg"
	"io"
	"log"
	"net/http"
	"strconv"
	"strings"

	"github.com/8ussai/16chan/backend/internal/moderation"
	"github.com/8ussai/16chan/backend/internal/store"
)

const (
	maxImageSize = 2 * 1024 * 1024
	maxImageSide = 2000
	jpegQuality  = 90
)

type ImageStore interface {
	SaveImage(ctx context.Context, data []byte, width, height int) (string, error)
	GetImage(ctx context.Context, id string) ([]byte, error)
}

func UploadImage(s ImageStore, moderator moderation.ImageModerator, limiter *UploadLimiter) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		ip := clientIP(r)
		if allowed, left := limiter.Allow(ip); !allowed {
			writeRateLimited(w, left)
			return
		}

		upload, err := io.ReadAll(http.MaxBytesReader(w, r.Body, maxImageSize))
		if err != nil {
			var tooLarge *http.MaxBytesError
			if errors.As(err, &tooLarge) {
				writeJSON(w, http.StatusRequestEntityTooLarge, map[string]string{"error": "image_too_large"})
				return
			}
			writeInvalidImage(w)
			return
		}

		picture, width, height, err := cleanJPEG(upload)
		if err != nil {
			writeInvalidImage(w)
			return
		}

		clean, err := moderator.CheckImage(r.Context(), picture)
		if err != nil {
			log.Println("check image:", err)
			writeJSON(w, http.StatusServiceUnavailable, map[string]string{"error": "moderation_unavailable"})
			return
		}
		if !clean {
			limiter.Blocked(ip)
			writeJSON(w, http.StatusUnprocessableEntity, map[string]string{"error": "image_rejected"})
			return
		}

		// Save the same bytes that HayaNet checked, never the uploaded file.
		id, err := s.SaveImage(r.Context(), picture, width, height)
		if err != nil {
			writeStoreError(w, "save image", err)
			return
		}
		writeJSON(w, http.StatusCreated, map[string]any{"id": id, "width": width, "height": height})
	}
}

func GetImage(s ImageStore) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		id := strings.ToLower(r.PathValue("id"))
		if !imageID.MatchString(id) {
			writeStoreError(w, "get image", store.ErrNotFound)
			return
		}

		picture, err := s.GetImage(r.Context(), id)
		if err != nil {
			writeStoreError(w, "get image", err)
			return
		}

		w.Header().Set("Content-Type", "image/jpeg")
		w.Header().Set("Content-Length", strconv.Itoa(len(picture)))
		w.Header().Set("X-Content-Type-Options", "nosniff")
		w.Header().Set("Cache-Control", "private, max-age=3600")
		if _, err := w.Write(picture); err != nil {
			log.Println("write image:", err)
		}
	}
}

func cleanJPEG(upload []byte) (picture []byte, width, height int, err error) {
	config, err := jpeg.DecodeConfig(bytes.NewReader(upload))
	if err != nil {
		return nil, 0, 0, err
	}
	if config.Width < 1 || config.Height < 1 || config.Width > maxImageSide || config.Height > maxImageSide {
		return nil, 0, 0, errors.New("wrong picture size")
	}

	decoded, err := jpeg.Decode(bytes.NewReader(upload))
	if err != nil {
		return nil, 0, 0, err
	}
	var file bytes.Buffer
	if err := jpeg.Encode(&file, decoded, &jpeg.Options{Quality: jpegQuality}); err != nil {
		return nil, 0, 0, err
	}
	return file.Bytes(), config.Width, config.Height, nil
}

func writeInvalidImage(w http.ResponseWriter) {
	writeJSON(w, http.StatusBadRequest, map[string]string{"error": "invalid_image"})
}
