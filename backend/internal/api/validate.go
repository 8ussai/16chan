package api

import (
	"errors"
	"strings"
	"unicode"
	"unicode/utf8"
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
