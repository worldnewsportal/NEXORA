# Building the NEXORA Editor APK with GitHub Actions

The APK is built **only on GitHub** (GitHub-hosted `ubuntu-latest` runners have the Android SDK; this Termux environment does not). The local repository is already initialized as a git repo with a `main` branch and an initial commit, and the workflow is at `.github/workflows/android.yml`.

## 1. Create an empty GitHub repository

On github.com: **New repository** → name e.g. `nexora-studio` → **Private or Public** → do **not** add a README / .gitignore / licence (keep it empty) → **Create repository**.

## 2. Link the local folder and push

Choose one method in Termux:

### A) HTTPS remote + Personal Access Token (no extra tools)

1. Create a token: GitHub → Settings → Developer settings → **Personal access tokens** → *Fine-grained token* limited to your new repo with **Contents: Read and write** (and **Actions: Read and write** if you want to trigger runs from CLI), or a classic token with `repo` scope. Copy it once — it is shown only once.
2. In Termux:

```bash
cd ~/Nexora
git remote add origin https://github.com/<YOUR_USER>/<YOUR_REPO>.git
git push -u origin main
# Username: <YOUR_USER>
# Password: paste the token (not your GitHub password)
```

To avoid retyping the token, store it with Git's credential helper (stored in plain text under `~/.git-credentials` — acceptable on a personal device only):

```bash
git config --global credential.helper store
```

### B) GitHub CLI (`gh`)

```bash
pkg install gh          # optional; if unavailable, use method A
cd ~/Nexora
gh auth login           # follow browser/device-code prompt
gh repo create nexora-studio --private --source=. --remote=origin --push
```

If you already created the empty repo on the website:

```bash
cd ~/Nexora
gh auth login
git remote add origin https://github.com/<YOUR_USER>/<YOUR_REPO>.git
git push -u origin main
```

### C) Using SSH keys instead of a token

```bash
ssh-keygen -t ed25519 -C "termux-nexora"
cat ~/.ssh/id_ed25519.pub    # add under GitHub → Settings → SSH and GPG keys
git remote add origin git@github.com:<YOUR_USER>/<YOUR_REPO>.git
git push -u origin main
```

(If a remote named `origin` already exists, use `git remote set-url origin <url>`.)

## 3. What the workflow does

`.github/workflows/android.yml` runs on every push to `main`, every pull request, and on manual **Run workflow** (Actions tab):

1. `npm ci`
2. `npm run typecheck`, `npm run lint`, `npm test`, `npm run build`
3. `npx cap sync android` (copies `dist/` into `android/app/src/main/assets/public`)
4. Installs Android SDK platform 37 + latest build-tools (Capacitor 9 / AGP 9.4.1)
5. `cd android && ./gradlew assembleDebug --no-daemon` → **debug-signed, installable APK**
6. Uploads artifact **`nexora-studio-debug-apk`** containing `app-debug.apk`
7. **Only if** the four signing secrets below exist: writes `keystore.properties`, builds `assembleRelease` + `bundleRelease`, uploads artifact **`nexora-studio-release`** (`app-release.apk` + `app-release.aab`), then deletes the temporary keystore files.

### Download the APK

GitHub repo → **Actions** → latest green *Android APK (NEXORA Editor)* run → **Artifacts** → download `nexora-studio-debug-apk` (it is a zip; unzip to get `app-debug.apk`) → copy to the phone → tap to install (allow *Install unknown apps* for the browser/file manager). Debug APKs are signed with the runner's debug key — fine for testing, **not** for Play Store publishing.

## 4. Signed release APK / AAB (optional)

Generate a release keystore **once** on your machine (never commit it; back it up):

```bash
keytool -genkeypair -v -keystore nexora-release.jks -alias nexora -keyalg RSA -keysize 2048 -validity 10000
base64 -w0 nexora-release.jks > nexora-release.jks.b64   # Termux: base64 -w 0 works with coreutils
```

Add repository secrets: GitHub repo → **Settings → Secrets and variables → Actions → New repository secret**:

| Secret name | Value |
|---|---|
| `ANDROID_KEYSTORE_BASE64` | contents of `nexora-release.jks.b64` (single line) |
| `ANDROID_KEYSTORE_PASSWORD` | keystore password |
| `ANDROID_KEY_ALIAS` | e.g. `nexora` |
| `ANDROID_KEY_PASSWORD` | key password (same as keystore if you pressed Enter) |

Or with `gh`:

```bash
gh secret set ANDROID_KEYSTORE_BASE64 < nexora-release.jks.b64
gh secret set ANDROID_KEYSTORE_PASSWORD
gh secret set ANDROID_KEY_ALIAS
gh secret set ANDROID_KEY_PASSWORD
```

Re-run the workflow. Delete the local `.b64` after setting the secret. **Signing material is never printed in logs and is deleted from the runner after the build**; the `android/` Gradle config only activates release signing when `android/keystore.properties` exists (git-ignored).

## 5. Honest verification status

- Workflow YAML and Capacitor Android scaffolding were generated and `npx cap sync android` was verified locally.
- **Run history:** (1) First run on 2026-12-25 (`51820764014`, commit `593fca2`) **failed at "Set up Android SDK"** because `android-actions/setup-android@v3` tries to install the removed legacy `tools` sdkmanager package on current runner images (`Failed to find package 'tools'`); all later steps were skipped. (2) Fix: the workflow now uses the runner's preinstalled sdkmanager directly (`/usr/local/lib/android/sdk`), accepts licenses, selects `platforms;android-37` + newest stable build-tools + platform-tools, and installs them. Subsequent runs are recorded below as they happen — do not assume success until a run is green.
- Earlier docs statements about device/device-artifact validation remain: **no APK has been installed or tested on a physical device** in this session.
 If a step fails (e.g. SDK package name/version on the runner image), open the failed step log and adjust the `sdkmanager` package line in `.github/workflows/android.yml` — the rest of the build is standard `./gradlew` output.
- Local Termux APK build was attempted and abandoned per request: use GitHub only. No APK has been installed or tested on a physical device in this session.
- iOS builds require macOS + Xcode and are **BLOCKED** on Termux; run Capacitor on a Mac/CI macOS runner (`npx cap add ios && npx cap sync ios && xcodebuild`).
