# Stockfish WASM engine notice

This directory contains unmodified files from the **Stockfish.js** npm package,
version **19.0.2** (Stockfish 19, "lite single-threaded" WebAssembly build):

- `stockfish-19-lite-single.js`
- `stockfish-19-lite-single.wasm`

The single-threaded lite build was chosen so analysis works on phones and
mobile Safari without `SharedArrayBuffer` or cross-origin isolation headers.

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
