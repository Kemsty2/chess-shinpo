# Stockfish WASM engine notice

This directory contains unmodified files from the **Stockfish.js** npm package,
version **19.0.2** (Stockfish 19, "lite single-threaded" WebAssembly build):

- `stockfish-19-lite-single.js`
- `stockfish-19-lite-single.wasm`

The single-threaded lite build was chosen so analysis works on phones and
mobile Safari without `SharedArrayBuffer` or cross-origin isolation headers.

SHA-256 checksums of the bundled files:

- `stockfish-19-lite-single.js`:
  `2ecba87750dc4dbd47085c1975610980f0cedba87ebab2e47a91f43ba5c3404c`
- `stockfish-19-lite-single.wasm`:
  `ee4f115bdb2d32cadf96cada104a05b5ec257d7ad6f57582190b49bc71f096de`

## Source

- Upstream project: <https://github.com/nmrugg/stockfish.js>
- Release: <https://github.com/nmrugg/stockfish.js/releases/tag/v19.0.2>
- Stockfish: <https://github.com/official-stockfish/Stockfish>
- npm package: `stockfish@19.0.2`

## License

Stockfish and Stockfish.js engine code are licensed under the **GNU General
Public License v3** (see `Copying.txt` in this directory). The engine files are
redistributed unmodified; the corresponding source is available at the upstream
links above. Chess Shinpo's own source code is separate from these engine files.

The engine is loaded only in a Web Worker from the same origin. All analysis
runs locally in the browser; no game positions leave the device.
