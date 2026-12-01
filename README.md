# Naadn Brahma

Naadn Brahma is a desktop window for [ACE-Step 1.5](https://github.com/ACE-Music/ACE-Step-1.5). It starts the local music studio and shows it in its own app on Windows, macOS, and Linux.

Indic lyrics stay on screen in their own script. The studio sings from a Latin pronunciation line, because the ACE-Step text encoder keeps English words whole and splits Gujarati, Devanagari, Tamil, and the other Indic scripts into unreadable bytes. English lyrics are left unchanged.

The app does not download model weights. ACE-Step downloads those on first launch.

## Indic languages

The vocal-language list includes these, under their real names:

- Hindi, Marathi, Sanskrit, Nepali (Devanagari)
- Gujarati
- Bengali and Assamese
- Punjabi (Gurmukhi)
- Odia
- Tamil
- Telugu
- Kannada
- Malayalam
- Urdu

Section tags such as `[Verse]` and `[Chorus]` stay as they are. Under the lyrics box, the studio shows the pronunciation it will sing. For Sanskrit written with long marks (`saṃskṛtaṃ sundaraṃ kāvyam`) or in SLP1 (`rAmaH`), the note also shows Devanagari so you can check the letters. Hindi-only dotted letters inside Sanskrit are pointed out.

This is a script and pronunciation check. It is not a full Sanskrit grammar parser.

## What you install

1. This repository, which is the desktop app and the Indic overlay.
2. ACE-Step 1.5, which is the music engine. The overlay was written against commit `ca1e85f` of <https://github.com/ACE-Music/ACE-Step-1.5>.
3. Node.js 22 or newer, for the desktop app.
4. Python 3.11 or 3.12, and [uv](https://docs.astral.sh/uv/).
5. A GPU is recommended. CPU works, and it is slow.

| Platform | Studio device | How the app launches it |
|---|---|---|
| Windows x64 | NVIDIA CUDA | `cuda`, PyTorch backend |
| Windows ARM64 (RTX Spark) | NVIDIA CUDA 13.5 | `cuda`, PyTorch backend. Do not use the stock Windows launcher. |
| Linux x64 or ARM64 | NVIDIA CUDA | `cuda`, PyTorch backend |
| macOS Apple silicon | Apple GPU | `auto` (the ACE-Step macOS stack) |

Set `ACESTEP_DEVICE` to `cpu` when the machine has no GPU. Set `ACESTEP_HOME` when ACE-Step is not in `~/Development/ACE-Step-1.5`.

## 1. Clone this app

```bash
git clone https://github.com/mehulupadhyay/naadn-brahma.git
cd naadn-brahma
```

Windows PowerShell uses the same commands when Git is installed.

## 2. Install ACE-Step

```bash
git clone https://github.com/ACE-Music/ACE-Step-1.5.git "$HOME/Development/ACE-Step-1.5"
cd "$HOME/Development/ACE-Step-1.5"
git checkout ca1e85f
uv sync
```

Windows:

```powershell
git clone https://github.com/ACE-Music/ACE-Step-1.5.git "$env:USERPROFILE\Development\ACE-Step-1.5"
Set-Location "$env:USERPROFILE\Development\ACE-Step-1.5"
git checkout ca1e85f
uv sync
```

`uv sync` installs the wheels ACE-Step pins for that operating system. The first model download happens later, when the studio starts.

### Windows on ARM64

The stock `start_gradio_ui.bat` installs x64 CUDA 12.8 wheels. Those wheels do not run on Windows ARM. Use the override file from this repo instead, after `uv sync` has created `.venv`:

```powershell
Set-Location "$env:USERPROFILE\Development\ACE-Step-1.5"
uv pip install --python .\.venv\Scripts\python.exe `
  --extra-index-url https://download.pytorch.org/whl/cu135 `
  -r ..\naadn-brahma\backend\overrides-win-arm64.txt
```

Adjust the path to `overrides-win-arm64.txt` if this repo is not a sibling of `Development`. Do not run `start_gradio_ui.bat` afterwards. It would replace this PyTorch build.

### macOS

Apple silicon uses the packages `uv sync` selects for `darwin` and `arm64`. The ACE-Step project also ships `start_gradio_ui_macos.sh` if you want the studio in a browser before you open the app. Naadn Brahma itself passes `--device auto`.

### Linux

`uv sync` selects the CUDA 12.8 wheels on x64 and the CUDA 13.0 wheels on aarch64. A current NVIDIA driver is required for those builds. For CPU only:

```bash
export ACESTEP_DEVICE=cpu
```

## 3. Apply Indic lyrics

From this repository:

```bash
# macOS and Linux
bash backend/apply-indic.sh "$HOME/Development/ACE-Step-1.5"
```

```powershell
# Windows
powershell -ExecutionPolicy Bypass -File backend\apply-indic.ps1 -AceHome "$env:USERPROFILE\Development\ACE-Step-1.5"
```

The script copies `backend/overlay` onto the ACE-Step checkout and installs the `indic-transliteration` package into that checkout's `.venv`. Re-run it after you update ACE-Step if a pull overwrites those files.

Check the overlay from the ACE-Step folder:

```bash
uv run python -m unittest acestep.indic_lyrics_test
```

Windows ARM, if `uv run` is not using the venv you just built:

```powershell
.\.venv\Scripts\python.exe -m unittest acestep.indic_lyrics_test
```

## 4. Launch the app

```bash
cd app
npm install
npm test
npm start
```

The first open loads the music models. That can take a minute. The window then shows the ACE-Step studio at `http://127.0.0.1:7860/`.

If a studio is already running on that port, the app attaches to it and does not stop it when you close the window. If the app started the studio, closing the window stops it.

Useful variables, set before `npm start`:

| Variable | Purpose |
|---|---|
| `ACESTEP_HOME` | Folder that contains `acestep/acestep_v15_pipeline.py` and `.venv` |
| `ACESTEP_DEVICE` | `cuda`, `auto`, `mps`, or `cpu` |
| `ACESTEP_LM_BACKEND` | `pt` is the default. `mlx` is the Apple silicon backend when you want it. |
| `ACESTEP_PORT` | Studio port. The default is `7860`. |
| `ACESTEP_CONFIG_PATH` | DiT checkpoint name. The default is `acestep-v15-turbo`. |
| `ACESTEP_LM_MODEL_PATH` | Language-model checkpoint. The default is `acestep-5Hz-lm-1.7B`. |

## 5. Build an installable app

Run these on the machine you want the app for. Electron builds for the system you are on.

```bash
cd app
npm install
npm run dist:win      # Windows: installer and an unpacked folder
npm run dist:mac      # macOS: dmg and an unpacked app
npm run dist:linux    # Linux: AppImage and an unpacked folder
```

Outputs land in `app/release/`. The packaged app still needs the ACE-Step checkout and `ACESTEP_HOME` when that checkout is not in `~/Development/ACE-Step-1.5`.

Windows SmartScreen or macOS Gatekeeper can warn on an unsigned build. The app is local and unsigned.

## Where the app looks for ACE-Step

1. `ACESTEP_HOME`
2. `~/Development/ACE-Step-1.5`
3. `~/ACE-Step-1.5`
4. A sibling folder named `ACE-Step-1.5` next to this repository

A folder counts only when it has `acestep/acestep_v15_pipeline.py` and a virtualenv Python (`.venv/Scripts/python.exe` on Windows, `.venv/bin/python` on macOS and Linux).

## License

Naadn Brahma is MIT, copyright 2026 mehulupadhyay. See [LICENSE](LICENSE).

ACE-Step 1.5 is a separate MIT project, copyright ACEStep. The files under `backend/overlay` are modifications of that project and stay under the ACE-Step MIT license. The studio logo in `app/assets` comes from ACE-Step.
