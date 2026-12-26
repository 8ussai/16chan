package api

import (
	"strings"
	"testing"
)

func TestCleanInput(t *testing.T) {
	tests := []struct {
		name string
		text string
		want string
	}{
		{"normal text", "من سيفوز؟ أنا!", "من سيفوز؟ أنا!"},
		{"diacritics and emoji", "مَرْحَبًا 😀", "مَرْحَبًا 😀"},
		{"spaces around", " \n مرحبا \n ", "مرحبا"},
		{"new line inside", "سطر\nآخر", "سطر\nآخر"},
		{"windows new line", "سطر\r\nآخر", "سطر\nآخر"},
		{"hidden character inside a word", "ك\u200bلب", "كلب"},
		{"hidden characters around", "\u200b مرحبا \u200f", "مرحبا"},
		{"only spaces", "   ", ""},
		{"only hidden characters", "\u200b\u200c", ""},
	}

	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			if got := cleanInput(tt.text); got != tt.want {
				t.Errorf("expected %q, got %q", tt.want, got)
			}
		})
	}
}

func TestCheckText(t *testing.T) {
	tests := []struct {
		name string
		text string
		want string // empty means the text is fine
	}{
		{"arabic", "مرحبا بالجميع", ""},
		{"empty", "", "invalid_input"},
		{"at the limit", strings.Repeat("ا", 100), ""},
		{"over the limit", strings.Repeat("ا", 101), "invalid_input"},
		{"english", "hello", "not_arabic"},
		{"one english word", "أنا أحب لعبة FIFA", "not_arabic"},
		{"one english letter", "أنا أحب هذه اللعبة x", "not_arabic"},
		{"one russian word", "أنا أحب هذه اللعبة привет", "not_arabic"},
		{"numbers, symbols and emoji", "فاز 3-1 😀!", ""},
		{"diacritics", "مَرْحَبًا", ""},
		{"no letters", "123 😀!", "not_arabic"},
		{"stretched word", "جـــــــميل", ""},
		{"stretching does not count as arabic", "hello ـــــــــــ", "not_arabic"},
	}

	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			got := ""
			if err := checkText(tt.text, 100); err != nil {
				got = err.Error()
			}
			if got != tt.want {
				t.Errorf("expected %q, got %q", tt.want, got)
			}
		})
	}
}
