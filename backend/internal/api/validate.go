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

	var letters, arabic int
	for _, r := range cleaned {
		if r == 'ـ' {
			continue
		}
		if unicode.IsLetter(r) {
			letters++
			if unicode.Is(unicode.Arabic, r) {
				arabic++
			}
		}
	}

	if arabic*2 <= letters {
		return errors.New("not_arabic")
	}

	return nil
}
