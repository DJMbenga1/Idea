# Drevnik '86 desktop builds

Run from the repository root on macOS with Node 24, npm, zip and the Xcode command line tools.

```sh
npm ci
npm ci --prefix desktop --ignore-scripts
node --test desktop/updates.test.cjs
npm run standalone
node desktop/build.mjs
```

The build packages the self-contained game from `dist/Drevnik86.html` into both desktop ZIPs in `dist/`. Run the standalone step each time to clean the output. macOS signs the Apple Silicon app ad hoc and verifies it with codesign. For local cross-builds on Linux, install `rcodesign` on PATH. To use verified, pre-downloaded Electron ZIPs, point `ELECTRON_ZIP_DIR` at their directory. The icons use the existing `public/crest.svg`.

[Drevnik '86 desktop](https://github.com/DJMbenga1/Idea/actions/workflows/desktop.yml) builds on pushes to main. The publish job checks that main still points to the built revision, then publishes both ZIPs, the HTML, its manifest and checksums together. Keep the update file names stable. The publish step also attaches copies as `Blackridge.html` and `Blackridge.json` for apps installed before the name change.

The shell serves a single page at `blackridge://game/` so local storage stays consistent. If the original `Blackridge` profile exists, the renamed app reuses it. An explicit `--user-data-dir` takes precedence. It only fetches game data from the fixed GitHub release URLs. The manifest contains the Actions run ID (zero for local builds) and the HTML's SHA-256 digest. A higher build is cached by atomic rename after verification. An invalid cache or a newer bundled game selects the included copy. The shell itself is only replaced by a fresh download.

Before publishing, Actions extracts the ZIPs on macOS and Windows and launches each game with Playwright in a temporary profile. The smoke test reloads a Pine Hollow setup and the main menu, checks the deployment map, campaign storage and renderer isolation, then exercises the field radio at 1280 × 720 and 1920 × 1080. To repeat it on either platform, run `node desktop/smoke.mjs <path-to-executable>` with the extracted `Drevnik '86.exe` or `Drevnik '86.app/Contents/MacOS/Drevnik '86`. Quote the path in the shell.
