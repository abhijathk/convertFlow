# securityFlow: Google Play listing pack

Text is ready to paste. The **App content** answers at the end are drafts of your declarations: check each one.

**Package:** live.convertflow.security · **Category:** Tools · **Price:** Free · **Contains ads:** No

**App name (30 max, 28 used):** securityFlow: Password & 2FA

**Short description (80 max):** Passwords, passphrases, 2FA codes, file encryption, PGP and SSH keys. Offline.

**Full description**

securityFlow puts everyday security tools on your phone, and everything happens on the phone itself: nothing you type, generate or encrypt is sent anywhere.

- Password generator: strong random passwords, memorable passphrases from the EFF word list, PINs and BIP39 recovery words
- Password strength checker: an estimate of how long a password would take to crack, with the patterns that weaken it
- Random tokens: API keys, secrets and hex, Base64 or Base32 strings from the phone's secure random source
- 2FA codes (TOTP): codes from a Base32 secret (RFC 6238), or a new secret with its otpauth:// link
- File hash: MD5, SHA-1 and SHA-2 checksums of any file, to check a download against its published hash
- Encrypt or decrypt a file: lock any file with a password (AES-256-GCM) and open it again later
- Key pairs and SSH keys: RSA, ECDSA and Ed25519 key pairs as PEM, with an OpenSSH public key line
- PGP: make a key pair, encrypt, decrypt, sign and verify messages, and check a key's fingerprint and expiry
- Classic ciphers: Vigenère, Atbash, Affine, Rail fence and Bacon, for puzzles and teaching
- Security analysis: identify a hash, audit HTTP headers and cookies, score a vulnerability with CVSS 3.1, decode packet headers, solve XOR and Caesar puzzles and spot look-alike domains

securityFlow has no internet permission, so it works anywhere and your data never leaves your device.

Part of the convertFlow family, alongside unitsFlow, businessFlow, chemistryFlow and hardwareFlow.

**Release notes (500 max), v1.0**
First release: 10 security tools with 29 screens, from password and passphrase generators and 2FA codes to file encryption, SSH and PGP keys, CVSS scoring and phishing domain checks. Everything runs on your phone, fully offline.

**Graphics in this folder:** play-icon.png, feature.png, phone-1 to phone-6 frames (empty until screenshots are captured), tablet.png, social.png.

## App content (DRAFT declarations, yours to confirm)

| Section | Draft answer | Why |
|---|---|---|
| Privacy policy | Link to an apps section of convertflow.live/privacy (see docs/android/PRIVACY-APPS-DRAFT.md) | The current page describes the website |
| App access | All functionality is available without special access | No sign-in |
| Ads | No | |
| Content rating | Reference or utility category; No to every content question; no purchases | Expected rating: Everyone / PEGI 3 |
| Target audience | 13 and over | Under 13 brings in the Families policy |
| Data safety | Collects no data; shares no data | No internet permission. Files picked for hashing or encryption are read on the phone and saved only where the person chooses |
| Government app | No | |
| Financial features | My app doesn't provide any financial features | BIP39 words are generated only; the app holds no wallet or funds |
| Health | No | |

**Permissions:** none beyond the defaults. Files are picked through Android's own file picker, which needs no storage permission.

**Check on a phone before submitting:** picking a file for File Hash and Encrypt (Android's file picker), saving an encrypted .jkenc file and opening it again with Decrypt, copying a password, and a 2FA code matching an authenticator app for the same secret.
