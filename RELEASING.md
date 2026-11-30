# Releasing The Gilded Gear

## Web (GitHub Pages)

`.github/workflows/pages.yml` builds and publishes the game on every push to `master`.

One-time setup: repository **Settings → Pages → Build and deployment → Source: GitHub Actions**.

> GitHub Pages on a **private** repository needs a paid GitHub plan (Pro, Team or Enterprise). On a free account,
> either make the repository public or host `dist/` elsewhere (any static host works; the build uses relative paths).

## Windows

`.github/workflows/desktop.yml` (Actions tab → **Build Windows** → Run workflow, or push a `v*` tag) builds:

- `The-Gilded-Gear-<version>-setup.exe`, an installer;
- `The-Gilded-Gear-<version>-portable.exe`, which runs without installing.

Download them from the finished run (Artifacts), or from the GitHub release when you pushed a tag. To build them on
your own PC: `npm run desktop:dist` (they land in `release/`). They aren't code-signed, so Windows asks before the
first run. Either file can be uploaded to itch.io as it is.

## Android

`.github/workflows/android.yml` (Actions tab → **Build Android** → Run workflow, or push a `v*` tag):

- always builds a **debug APK** you can sideload for testing;
- when the signing secrets below are set, also builds a **release-signed APK** and an **AAB** for the Play Store;
- on a tag, attaches everything to a GitHub release.

The version (name and code) comes from `package.json`, so bump it there before tagging.

### One-time: create your upload key

Keep this key safe and backed up. If you publish to the Play Store and lose it, you can't ship updates
(Play App Signing lets you reset an *upload* key, but it's a support request).

Run this yourself (it asks you to choose the passwords; `keytool` comes with any JDK):

```powershell
keytool -genkeypair -v -keystore gilded-gear-upload.jks -alias gilded-gear -keyalg RSA -keysize 4096 -validity 10000
```

Store the `.jks` file **outside** the repository (it's also git-ignored, just in case).

### One-time: add the secrets to GitHub

Repository **Settings → Secrets and variables → Actions → New repository secret**:

| Secret | Value |
| --- | --- |
| `ANDROID_KEYSTORE_BASE64` | the keystore, base64-encoded (see below) |
| `ANDROID_KEYSTORE_PASSWORD` | the keystore password |
| `ANDROID_KEY_ALIAS` | `gilded-gear` (or whatever alias you chose) |
| `ANDROID_KEY_PASSWORD` | the key password (often the same as the keystore password) |

To get the base64 text on Windows (copies it to the clipboard):

```powershell
[Convert]::ToBase64String([IO.File]::ReadAllBytes("C:\path\to\gilded-gear-upload.jks")) | Set-Clipboard
```

### Building a signed release locally (optional)

Needs JDK 21 and the Android SDK (Android Studio installs both). Create `android/keystore.properties`
(git-ignored):

```properties
storeFile=C:/path/to/gilded-gear-upload.jks
storePassword=...
keyAlias=gilded-gear
keyPassword=...
```

Then `npm run build`, `npx cap sync android`, and in `android/`: `./gradlew bundleRelease`.

## Store listing

`docs/store/listing.md` has the name, short and full descriptions, category, content-rating and data-safety
answers, ready to paste into the Play Console. Screenshots (2560×1440) and the 1024×500 feature graphic are in
`docs/store/`; regenerate the screenshots with `npm run dev` in one terminal and `npm run screenshots` in another.
The privacy policy is served with the web build at https://ritchw96.github.io/GIlded-Gear/privacy.html.

## Desktop

`npm run desktop:dist` builds an installer into `release/` for the OS you're on (Windows NSIS, macOS DMG,
Linux AppImage).
