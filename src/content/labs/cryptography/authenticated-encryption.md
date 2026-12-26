---
title: "Encrypting data so that nobody can change it"
description: "Authenticated encryption in Go: what a nonce is for, when AES-GCM runs out of safe messages, and what associated data does."
category: "cryptography"
technologies: ["Go", "AES-GCM", "XChaCha20-Poly1305"]
order: 6
---

Encryption alone hides data, but does not stop anyone from changing it. With some older modes, an attacker who cannot read a message can still flip chosen bits in it. Authenticated encryption adds a tag that proves the message is unchanged. If one bit differs, decryption fails.

## Seal and open

```go
// seal encrypts plaintext and puts the nonce in front of the result.
func seal(key, plaintext, context []byte) ([]byte, error) {
	block, err := aes.NewCipher(key) // 32 bytes gives AES-256
	if err != nil {
		return nil, err
	}
	gcm, err := cipher.NewGCM(block)
	if err != nil {
		return nil, err
	}
	nonce := make([]byte, gcm.NonceSize())
	if _, err := rand.Read(nonce); err != nil { // crypto/rand
		return nil, err
	}
	return gcm.Seal(nonce, nonce, plaintext, context), nil
}

func open(key, sealed, context []byte) ([]byte, error) {
	block, err := aes.NewCipher(key)
	if err != nil {
		return nil, err
	}
	gcm, err := cipher.NewGCM(block)
	if err != nil {
		return nil, err
	}
	if len(sealed) < gcm.NonceSize() {
		return nil, errors.New("message too short")
	}
	nonce, ciphertext := sealed[:gcm.NonceSize()], sealed[gcm.NonceSize():]
	return gcm.Open(nil, nonce, ciphertext, context)
}
```

Since Go 1.24, `cipher.NewGCMWithRandomNonce` handles the nonce for you. Use it if you can.

## Never use a nonce twice

The nonce is a number used once. It is not secret, which is why it can travel with the message. But if two messages use the same key and nonce, AES-GCM breaks badly: an attacker learns the XOR of the two messages, and can work out how to forge new ones.

With 96 random bits, a repeat is unlikely but not impossible. NIST's limit is $2^{32}$ messages for one key, which keeps the risk below one in $2^{32}$. A busy service sending 10,000 messages a second gets there in about five days. Before that, change the key.

XChaCha20-Poly1305 has a 192-bit nonce, so random nonces are safe for any realistic number of messages.

## AES-GCM or ChaCha20

| | AES-GCM | XChaCha20-Poly1305 |
| :--- | :--- | :--- |
| Fast on | processors with AES instructions, which is nearly every server and recent phone | any processor |
| Without that hardware | slower, and hard to write without leaking timing | no difference |
| Random nonces | up to $2^{32}$ messages per key | no practical limit |
| In Go | standard library | `golang.org/x/crypto` |

## Associated data

The `context` argument is not encrypted, but it is part of what the tag protects. Use it to tie a message to its place.

Say you encrypt a phone number for each user. Someone who can write to the database could copy the encrypted value from user 7 to user 8, and it would decrypt without complaint. If you pass the user's id and the column name as context, the copy fails to open.

## What this does not solve

- **Where the key lives.** Use a key management service, and plan how to change keys before you need to.
- **Replay.** An old message is still valid. Add a counter or a time if that matters.
- **Length.** The encrypted message is as long as the original, plus 28 bytes.
