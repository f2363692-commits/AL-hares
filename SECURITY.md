# Security Policy & Cryptographic Boundary Disclosures (`SECURITY.md`)

## 1. Research Artifact Status

**Al-Haris** (`haris_core` + `al_haris`) is published as an **academic research software artifact** accompanying a peer-reviewed cybersecurity and cryptography study. While it uses established `RustCrypto` implementations (`aes-gcm`, `rsa`, `pbkdf2`, `sha2`, `pkcs8`, `zeroize`) and enforces authenticated encryption across all message, container, and steganography formats, it has **not** undergone independent third-party cryptographic auditing or formal NIST CAVP/ACVP validation. Do not deploy it in life-critical or high-assurance production environments without independent review.

---

## 2. Known Dependency & Implementation Disclosures

### 2.1 `RUSTSEC-2023-0071` (`rsa` Crate v0.9.10 — Marvin Attack Advisory)
- **Advisory:** Upstream `rsa = "0.9.10"` carries an advisory regarding potential timing side-channels during PKCS#1 v1.5 decryption (Marvin attack).
- **Mitigation & Exposure Analysis in Al-Haris:**
  1. Static audit of `haris_core/src/*.rs` confirms **zero** invocations of `Pkcs1v15Encrypt` or `Pkcs1v15Sign`; only `Oaep` (with `SHA-256`) and `Pss` (with `SHA-256`) are used.
  2. Private-key unwrapping is triggered locally by explicit user interaction rather than an automated network decryption oracle.
  3. Eliminating classical RSA timing and quantum vulnerabilities altogether is a primary motivation for the staged hybrid PQC KEM migration roadmap analyzed in the accompanying manuscript.

### 2.2 NIST SP 800-38D Nonce Management
- Envelope (`ALHARIS1.`) and v1 sealed payloads generate a fresh 256-bit ephemeral session key and 96-bit OS CSPRNG nonce (`aes_gcm::aead::OsRng`) per encryption operation.
- Large `*.alh` v2 streaming containers (up to 5 GiB) divide data into 1 MiB authenticated chunks using a deterministic STREAM nonce construction (`7-byte random prefix || u32 big-endian chunk counter || u8 final-chunk flag`) bound to the full container header via AAD, preventing chunk reordering, truncation, or splicing.

### 2.3 Secret Hygiene in Repository
- No private keys (`*.pem`, `*.key`), Android release signing keystores (`*.jks`, `*.keystore`), passphrases, or environment secrets are stored in this repository.

---

## 3. Reporting a Vulnerability

Please **do not** report security vulnerabilities through public GitHub issues.

Instead, use **GitHub Private Vulnerability Reporting** (`Security` tab → `Report a vulnerability` on https://github.com/f2363692-commits/AL-hares/security/advisories/new) so findings can be reviewed responsibly and documented for research transparency.
