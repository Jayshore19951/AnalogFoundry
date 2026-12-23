# AnalogFoundry CPS

Version 0.1.0 — offline analog channel workspace, with a UV-32-oriented workflow.

## Run

Open `index.html` in a modern browser. No installation, server, account, or internet connection is required. For a consistent browser storage origin, you may instead run `python3 -m http.server 8000` in this folder and open http://localhost:8000. Browser local storage is not a backup: use **Save JSON** regularly.

## Features

- Add, edit, duplicate, delete and search channels.
- Assign workspace zones and filter by zone.
- RX/TX frequencies, receive-only designation, FM/NFM/AM, power and scan skip.
- CTCSS, DCS, polarity and cross-tone fields.
- Calculate TX frequency from RX plus a signed offset.
- Save/load native JSON projects and import/export common CHIRP CSV fields.
- Offline local browser persistence where supported.

## Scope and limitations

This is a **codeplug workspace**, not a verified UV-32 programmer. It does not connect to a radio, read or write its memory, flash firmware, or configure the radio's actual zone tables. Workspace zones are preserved in native JSON, not in CHIRP CSV. CSV export uses sequential locations starting at 0; other CHIRP fields not represented in the editor are not preserved. Check the receiving application's requirements and verify all imported/exported values before use. AM and other settings may not be supported by a particular radio. Frequency validation is generic, not a hardware or regulatory authorization check. Transmit only where authorized.

## Project structure

- `index.html`: interface
- `src/app.js`: channel editor, persistence and CSV conversion
- `src/style.css`: styling
- `examples/`: sample workspace and CSV
- `docs/ROADMAP.md`: hardware integration milestones
- `LICENSE`: MIT license

## Publish

Upload the contents of this directory to a static web host or a public repository. For GitHub Pages, publish the repository root from the desired branch in Settings → Pages. The app uses relative asset paths and needs no build step. Review the license and project name before publishing. No affiliation with RadioFoundry, CHIRP or Baofeng is implied.

## Development

The application is plain HTML, CSS and JavaScript. Run `node --check src/app.js` to check syntax. Browser testing and real-device compatibility testing remain necessary before describing a release as production-ready or a UV-32 programmer.
