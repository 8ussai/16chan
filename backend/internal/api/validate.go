package api

import (
	"errors"
	"regexp"
	"slices"
	"strings"
	"unicode"
	"unicode/utf8"
)

var (
	imagePositions = []string{"top", "bottom", "left", "right"}
	imageID        = regexp.MustCompile(`^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$`)
)

func cleanInput(text string) string {
	cleaned := strings.Map(func(r rune) rune {
		switch {
		case r == '\n':
			return r
		case unicode.IsControl(r), unicode.Is(unicode.Cf, r):
			return -1
		default:
			return r
		}
	}, text)

	return strings.TrimSpace(cleaned)
}

func checkText(cleaned string, limit int) error {
	count := utf8.RuneCountInString(cleaned)
	if count == 0 || count > limit {
		return errors.New("invalid_input")
	}

	hasArabic := false
	for _, r := range cleaned {
		// Numbers, symbols and emoji are fine, and ـ only stretches a word.
		if !unicode.IsLetter(r) || r == 'ـ' {
			continue
		}
		if !unicode.Is(unicode.Arabic, r) {
			return errors.New("not_arabic")
		}
		hasArabic = true
	}

	if !hasArabic {
		return errors.New("not_arabic")
	}

	return nil
}

// checkImageIDs returns the ids in small letters, so the same id can't be sent twice in two ways.
func checkImageIDs(ids []string, limit int) ([]string, error) {
	if len(ids) > limit {
		return nil, errors.New("invalid_input")
	}

	var checked []string
	for _, id := range ids {
		id = strings.ToLower(id)
		if !imageID.MatchString(id) || slices.Contains(checked, id) {
			return nil, errors.New("invalid_input")
		}
		checked = append(checked, id)
	}
	return checked, nil
}
