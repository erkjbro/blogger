package auth

import (
	"errors"
	"sync"

	"golang.org/x/crypto/bcrypt"
)

const (
	// MinPasswordLen is counted in characters.
	MinPasswordLen = 8
	// MaxPasswordBytes is bcrypt's input limit; longer input would be silently truncated.
	MaxPasswordBytes = 72
)

// BcryptCost is the work factor for new hashes. Tests lower it for speed.
var BcryptCost = 12

var ErrPasswordTooLong = errors.New("password exceeds 72 bytes")

func HashPassword(password string) (string, error) {
	if len(password) > MaxPasswordBytes {
		return "", ErrPasswordTooLong
	}
	b, err := bcrypt.GenerateFromPassword([]byte(password), BcryptCost)
	return string(b), err
}

// CheckPassword reports whether password matches the bcrypt hash.
func CheckPassword(hash, password string) bool {
	return bcrypt.CompareHashAndPassword([]byte(hash), []byte(password)) == nil
}

var dummyHash = sync.OnceValue(func() []byte {
	b, _ := bcrypt.GenerateFromPassword([]byte("timing-equalizer"), BcryptCost)
	return b
})

// SpendHashTime runs one bcrypt comparison against a throwaway hash, so a login
// for an unknown email takes as long as one with a wrong password and the
// response time doesn't reveal which emails are registered.
func SpendHashTime(password string) {
	_ = bcrypt.CompareHashAndPassword(dummyHash(), []byte(password))
}
