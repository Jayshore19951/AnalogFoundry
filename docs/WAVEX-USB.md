# WaveX UV-32 USB reading (0.4.0 preview)

This reads the stored channel and zone-name tables only, not a full memory backup. It does not restore, write, erase, flash, or transmit. Keep a separate full backup made with the official WaveX CPS. Hardware compatibility has not yet been verified.

## macOS and other desktop platforms

1. Confirm the UV-32 runs WaveX 9.0–9.4. Stock firmware and other versions are unsupported.
2. From the repository root, run `python3 -m http.server 8000 --bind 127.0.0.1`.
3. Open http://localhost:8000 in desktop Chrome or Edge. Safari and Firefox do not provide the required Web Serial API.
4. Close CHIRP, the official WaveX CPS and other programs using the serial port. Connect the USB programming cable, turn the radio on and leave it on its normal home screen.
5. Click **Read from radio** and select the USB serial adapter (for example, a CH340 cable). Wait for the read and link exit to finish.
6. Review the channels and zone names. Select **Save JSON** for local workspace storage, or **Export CHIRP CSV** for interoperable channel fields. The latter cannot preserve native zone membership or all radio settings.

A failed transfer or rejected replacement keeps the previous workspace. If the link cannot exit cleanly, return the radio to its normal home screen before retrying. If necessary disconnect the cable and power cycle the radio. No full backup or private channels are sent to a web service. Local storage and exports can contain private channel data.

## Safety boundaries and implementation

- Web Serial opens 115200 baud, 8N1, no flow control. The documented wake sequence is followed by H (handshake), V (version), R (read), and Q (exit). No other framed command is permitted.
- Firmware versions outside 9.0–9.4 are rejected before memory reads. This is a conservative compatibility gate, not proof that every firmware in that range is compatible.
- R requests are bounded to the CHXB stored channel table at 0x1F0000 and the 184-byte WXZN zone-name table at 0x1F8000, with a maximum of 256 bytes per request.
- Checksums, headers, lengths and channel count are validated. The channel header is re-read to detect changes during transfer; this does not guarantee an atomic snapshot. A successful read must also acknowledge Q and close the port before replacing the workspace.
- An absent stored CHXB table is rejected; default firmware channels and radio-wide settings are not synthesized.
- The protocol implementation uses independently written JavaScript and interoperable format facts from the [WaveX CHIRP driver pinned to 0463390506746fd77958dd9b52572046c4eb5f50](https://github.com/uv32-wavex/wavex-uv32/blob/0463390506746fd77958dd9b52572046c4eb5f50/chirp/wavex_uv32.py). AnalogFoundry retains its MIT license; upstream driver code (GPL-3.0-or-later) and firmware are not bundled.

Run `node --test tests/*.test.js` (Node.js 20+) for the synthetic protocol simulator, Web Streams adapter and mocked CPS integration tests. Real browser and hardware validation remain outstanding. No private backup or decoded channel data is checked in.
