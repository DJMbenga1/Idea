# Blackridge desktop builds

Run from the repository root on macOS with Node 24, npm, zip and the Xcode command line tools.

```sh
npm ci
npm ci --prefix desktop --ignore-scripts
node --test desktop/updates.test.cjs
npm run standalone
node desktop/build.mjs
```

The build packages the self-contained game from `dist/Blackridge.html` into both desktop ZIPs in `dist/`. Run the standalone step each time to clean the output. macOS signs the Apple Silicon app ad hoc and verifies it with codesign. For local cross-builds on Linux, install `rcodesign` on PATH. To use verified, pre-downloaded Electron ZIPs, point `ELECTRON_ZIP_DIR` at their directory. The icons use the existing `public/crest.svg`.

[Blackridge desktop](https://github.com/DJMbenga1/Idea/actions/workflows/desktop.yml) builds on pushes to main. The publish job checks that main still points to the built revision, then publishes both ZIPs, the HTML, its manifest and checksums together. Keep the asset names stable. The download links and installed apps follow the repository's latest release.

The shell serves a single page at `blackridge://game/` so local storage stays consistent. It only fetches game data from the fixed GitHub release URLs. The manifest contains the Actions run ID (zero for local builds) and the HTML's SHA-256 digest. A higher build is cached by atomic rename after verification. An invalid cache or a newer bundled game selects the included copy. The shell itself is only replaced by a fresh download.

Before publishing, Actions extracts the ZIPs on macOS and Windows and launches each game with Playwright in a temporary profile. The smoke test reloads a Pine Hollow setup and the main menu, checks the deployment map, campaign storage and renderer isolation, then exercises the field radio at 1280 × 720 and 1920 × 1080. To repeat it on either platform, run `node desktop/smoke.mjs <path-to-executable>` with the extracted Blackridge.exe or Blackridge.app/Contents/MacOS/Blackridge.
