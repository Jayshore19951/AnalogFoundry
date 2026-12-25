# AnalogFoundry CPS

Version 0.5.0 development preview — read-only USB memory backup, connection diagnostics, channel retrieval and offline workspace.

## Run

Open `index.html` in a modern browser. Offline features need no installation, server, account, or internet connection. USB reading requires desktop Chrome or Edge on localhost or HTTPS. For a consistent browser storage origin, you may instead run `python3 -m http.server 8000 --bind 127.0.0.1` in this folder and open http://localhost:8000. Browser local storage is not a backup: use **Save JSON** regularly.

## Features

- Check connection and identify WaveX firmware and reported flash memory.
- Download a complete 2 MiB external-memory backup for a matching chip, with progress, cancellation, CRC checks and a SHA-256 fingerprint.
- Read stored WaveX UV-32 channels and zone names over USB, with per-block checksums and a restricted command/address allowlist.
- Import full 2 MiB WaveX UV-32 memory backups locally; decode channel slots, zone names, frequency offsets, tones, modes, power and scan skip.
- Add, edit, duplicate, delete and search channels.
- Assign workspace zones and filter by zone.
- RX/TX frequencies, receive-only designation, FM/NFM/AM, power and scan skip.
- CTCSS, DCS, polarity and cross-tone fields.
- Calculate TX frequency from RX plus a signed offset.
- Save/load native JSON projects and import/export common CHIRP CSV fields.
- Offline local browser persistence where supported.

## Import a WaveX backup

Open the app and choose **Import WaveX backup (.bin)**. Select a full WaveX CPS memory backup, review the decoded channels and zones, then save JSON or export CHIRP CSV. Nothing is sent to the radio or a server. Keep your original backup separate. See [WaveX backup format, CSV limitations, privacy and licensing](docs/WAVEX-BACKUP.md).

## Read from a WaveX UV-32 over USB

Use desktop Chrome or Edge, start the local server above, connect the programming cable and select **Read from radio**. Only WaveX 9.0–9.4 is accepted by this experimental adapter. **Check connection** reports firmware and flash identity without reading channel records. **Back up memory (.bin)** retrieves the complete external memory of a reported 2 MiB chip in a separate, opt-in operation. Keep your original official backup. See [USB read instructions and limitations](docs/WAVEX-USB.md).

## Scope and limitations

This is a **codeplug workspace**, not a verified UV-32 programmer. Its experimental adapter reads stored channel and zone tables or, with explicit confirmation, 2 MiB external memory. It cannot write memory, flash firmware, transmit, or configure the radio's actual zone tables. Workspace zones are preserved in native JSON, not in CHIRP CSV. CSV export preserves imported channel locations; zone membership and inherited radio settings are not native CSV fields. Nominal power identifiers are not measured transmitter power. Other CHIRP fields not represented in the editor are not preserved. Check the receiving application's requirements and verify all imported/exported values before use. AM and other settings may not be supported by a particular radio. Frequency validation is generic, not a hardware or regulatory authorization check. Transmit only where authorized.

## Project structure

- `index.html`: interface
- `src/app.js`: channel editor and persistence
- `src/wavex-backup.js`: offline binary decoder
- `src/wavex-serial.js`: restricted read-only Web Serial adapter
- `src/channel-csv.js`: CHIRP CSV import/export
- `tests/`: synthetic decoder, CSV and mocked CPS regression tests
- `src/style.css`: styling
- `examples/`: sample workspace and CSV
- `docs/ROADMAP.md`: hardware integration milestones
- `LICENSE`: MIT license

## Publish

Upload the contents of this directory to a static web host or a public repository. For GitHub Pages, publish the repository root from the desired branch in Settings → Pages. The app uses relative asset paths and needs no build step. Review the license and project name before publishing. No affiliation with RadioFoundry, CHIRP or Baofeng is implied.

## Development

The application is plain HTML, CSS and JavaScript. Run `node --test tests/*.test.js` with Node.js 20+ for automated regression tests. The repository owner reported successful 0.4.0 live channel/zone reading and CSV export after a WaveX update (exact version not supplied). 0.5.0 backup, diagnostics and cancellation still require real browser and device testing. Browser testing and real-device compatibility testing remain necessary before describing a release as production-ready or a UV-32 programmer.
