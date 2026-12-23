# AnalogFoundry CPS

Version 0.2.0-dev — development source for an analog firmware + CPS project.

## New in this development branch

- A [UV-32 firmware backend](firmware/uv32/) based on WaveX 9.3 (GPL-3.0), with the upstream receive-only flag set, AF-UV labels and a device identification marker. Source only; not hardware-tested.
- Full RadioFoundry source available as a pinned reference submodule at `upstream/radiofoundry` (MIT). Initialize with `git submodule update --init --recursive` if needed for reference development; not needed for UV-32 builds.
- [Device lab](radio.html): experimental custom channel/zone read and backup over Web Serial for radios already running WaveX 9.3 or AF-UV development firmware. No stock read, memory writes or flashing.
- [Firmware development and device support](docs/FIRMWARE.md), including build instructions and release gates.
- Run `node --test tests/analog-link.test.mjs` to test framing, validation, decoding and simulated serial communication.

**Do not flash this development firmware.** Factory firmware restoration on the UV-32 may not be available. Hardware validation is required before any radio release.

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

This is a **codeplug workspace**, not a verified UV-32 programmer. The editor itself does not connect to or write a radio. The separate device lab has experimental read-only custom-channel support for compatible WaveX firmware (not the stock UV-32). It does not flash firmware or write the radio's zone tables. Workspace zones are preserved in native JSON, not in CHIRP CSV. CSV export uses sequential locations starting at 0; other CHIRP fields not represented in the editor are not preserved. Check the receiving application's requirements and verify all imported/exported values before use. AM and other settings may not be supported by a particular radio. Frequency validation is generic, not a hardware or regulatory authorization check. Transmit only where authorized.

## Project structure

- `index.html`: interface
- `src/app.js`: channel editor, persistence and CSV conversion
- `src/style.css`: styling
- `examples/`: sample workspace and CSV
- `docs/ROADMAP.md`: hardware integration milestones
- `LICENSE`: MIT license for CPS; firmware/uv32/LICENSE: GPL-3.0; licenses/RadioFoundry.txt: upstream MIT notice

## Publish

Upload the contents of this directory to a static web host or a public repository. For GitHub Pages, publish the repository root from the desired branch in Settings → Pages. The app uses relative asset paths and needs no build step. Review the license and project name before publishing. No affiliation with RadioFoundry, CHIRP or Baofeng is implied.

## Development

The application is plain HTML, CSS and JavaScript. Run `node --check src/app.js` to check syntax. Browser testing and real-device compatibility testing remain necessary before describing a release as production-ready or a UV-32 programmer.
