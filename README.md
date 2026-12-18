# BotBot

## Android release APK

Push a version tag such as `v1.0.0` to build a signed release APK and attach it
to a GitHub Release.

Configure these repository Actions secrets before tagging:

- `ANDROID_KEYSTORE_BASE64`: the release keystore encoded as Base64
- `ANDROID_KEYSTORE_PASSWORD`: the keystore password
- `ANDROID_KEY_ALIAS`: the signing key alias
- `ANDROID_KEY_PASSWORD`: the signing key password

The workflow builds `app/build/outputs/apk/release/app-release.apk`. Keep the
keystore and its passwords private; the same signing key should be used for
future releases so users can install updates.