package api

import (
	"encoding/json"
	"errors"
	"log"
	"net/http"

	"github.com/8ussai/16chan/backend/internal/store"
)

func writeJSON(w http.ResponseWriter, status int, data any) {
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(status)
	if err := json.NewEncoder(w).Encode(data); err != nil {
		log.Println("write json:", err)
	}
}

func writeInvalid(w http.ResponseWriter, field string) {
	writeJSON(w, http.StatusBadRequest, map[string]string{"error": "invalid_input", "field": field})
}

func writeStoreError(w http.ResponseWriter, action string, err error) {
	if errors.Is(err, store.ErrNotFound) {
		writeJSON(w, http.StatusNotFound, map[string]string{"error": "not_found"})
		return
	}
	log.Println(action+":", err)
	writeJSON(w, http.StatusInternalServerError, map[string]string{"error": "internal"})
}
