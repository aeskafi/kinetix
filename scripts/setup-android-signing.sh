#!/usr/bin/env bash
set -euo pipefail

# Securely generates a permanent Android release keystore, populates the
# gitignored root .env file (mode 600), and prints instructions for adding
# the 4 required secrets to GitHub Actions.

REPO_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
KEYSTORE_REL="android/kinetix-release.jks"
KEYSTORE_ABS="${REPO_ROOT}/${KEYSTORE_REL}"
ENV_FILE="${REPO_ROOT}/.env"
ALIAS="${ANDROID_KEY_ALIAS:-kinetix}"

if ! command -v keytool >/dev/null 2>&1; then
  echo "Error: 'keytool' not found. Install a JDK (e.g. OpenJDK 17 or 21) and re-run." >&2
  exit 1
fi

if ! command -v base64 >/dev/null 2>&1; then
  echo "Error: 'base64' command not found." >&2
  exit 1
fi

if [ -f "$KEYSTORE_ABS" ]; then
  echo "Existing keystore found at ${KEYSTORE_REL}."
  echo "Refusing to overwrite it (changing your keystore breaks in-place Android updates)."
  exit 1
fi

echo "Generating permanent Android release keystore at ${KEYSTORE_REL} (alias: ${ALIAS})"
read -r -s -p "Enter new keystore password (min 6 chars): " STORE_PASS
echo
read -r -s -p "Confirm keystore password: " STORE_PASS_CONFIRM
echo

if [ -z "$STORE_PASS" ] || [ "$STORE_PASS" != "$STORE_PASS_CONFIRM" ]; then
  echo "Error: passwords did not match or were empty." >&2
  exit 1
fi

if [ ${#STORE_PASS} -lt 6 ]; then
  echo "Error: password must be at least 6 characters." >&2
  exit 1
fi

mkdir -p "$(dirname "$KEYSTORE_ABS")"
keytool -genkeypair -v \
  -keystore "$KEYSTORE_ABS" \
  -storetype PKCS12 \
  -alias "$ALIAS" \
  -keyalg RSA \
  -keysize 2048 \
  -validity 10000 \
  -storepass "$STORE_PASS" \
  -keypass "$STORE_PASS" \
  -dname "CN=Kinetix, O=Kinetix, L=Unknown, S=Unknown, C=US"

chmod 600 "$KEYSTORE_ABS"

if base64 --help 2>&1 | grep -q -- '-w'; then
  B64="$(base64 -w 0 "$KEYSTORE_ABS")"
else
  B64="$(base64 < "$KEYSTORE_ABS" | tr -d '\n\r ')"
fi

umask 077
cat > "$ENV_FILE" <<EOF
# Local Android Release Signing Configuration (gitignored - keep secure!)
# Add the 4 secrets below to GitHub:
#   Repository Settings -> Secrets and variables -> Actions

ANDROID_KEYSTORE_PATH=${KEYSTORE_REL}
ANDROID_KEYSTORE_BASE64=${B64}
ANDROID_KEYSTORE_PASSWORD=${STORE_PASS}
ANDROID_KEY_ALIAS=${ALIAS}
ANDROID_KEY_PASSWORD=${STORE_PASS}
EOF
chmod 600 "$ENV_FILE"

echo
echo "Done!"
echo "  Keystore saved to : ${KEYSTORE_REL} (chmod 600, gitignored)"
echo "  Env file saved to : .env (chmod 600, gitignored)"
echo
echo "Next steps:"
echo "  1. Back up ${KEYSTORE_REL} and your password somewhere safe (password manager / encrypted backup)."
echo "  2. Open .env and copy these 4 values into GitHub -> Settings -> Secrets and variables -> Actions:"
echo "       - ANDROID_KEYSTORE_BASE64"
echo "       - ANDROID_KEYSTORE_PASSWORD"
echo "       - ANDROID_KEY_ALIAS"
echo "       - ANDROID_KEY_PASSWORD"
echo "  3. Trigger a new tagged release. Note: devices running older debug-signed APKs must uninstall once before installing the first release-signed APK."
