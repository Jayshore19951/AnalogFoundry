# WaveX UV-32 USB tools (0.5.0 preview)

The channel reader retrieves the stored channel and zone-name tables. A separate explicit backup action retrieves 2 MiB of external memory if the chip reports that size. Neither operation restores, writes, erases, flashes, or transmits. Keep a separate full backup made with the official WaveX CPS. The owner reported successful 0.4.0 hardware channel/zone reading and CSV export after updating WaveX; exact firmware version is not supplied. The new 0.5.0 features still need physical testing.

## macOS and other desktop platforms

1. Confirm the UV-32 runs WaveX 9.0–9.4. Stock firmware and other versions are unsupported.
2. From the repository root, run `python3 -m http.server 8000 --bind 127.0.0.1`.
3. Open http://localhost:8000 in desktop Chrome or Edge. Safari and Firefox do not provide the required Web Serial API.
4. Close CHIRP, the official WaveX CPS and other programs using the serial port. Connect the USB programming cable, turn the radio on and leave it on its normal home screen.
5. Click **Read from radio** and select the USB serial adapter (for example, a CH340 cable). Wait for the read and link exit to finish.
6. Review the channels and zone names. Select **Save JSON** for local workspace storage, or **Export CHIRP CSV** for interoperable channel fields. The latter cannot preserve native zone membership or all radio settings.

A failed transfer or rejected replacement keeps the previous workspace. If the link cannot exit cleanly, return the radio to its normal home screen before retrying. If necessary disconnect the cable and power cycle the radio. No full backup or private channels are sent to a web service. Local storage and exports can contain private channel data.

## Connection check and backup

- **Check connection** reports the accepted WaveX version and three-byte external flash JEDEC identity. The reported memory size is calculated from the JEDEC capacity byte; this is not independent authentication of the device model. No R requests are sent.
- **Back up memory (.bin)** asks for confirmation, opens a serial link, checks the firmware and chip capacity, and reads 8,192 sequential 256-byte chunks of external memory. It is intentionally limited to a reported 2 MiB chip. The firmware's internal memory region is not read.
- Leave the radio powered on and connected; expect several minutes of transfer. Use **Cancel transfer** to stop; the current command must finish or time out, then the adapter attempts Q and closes the port. No partial backup is offered.
- Once all blocks pass CRC and the exit/close succeed, the app computes a SHA-256 fingerprint using browser Web Crypto and requests a local binary download. It never imports the backup automatically or changes the existing workspace. Verify the downloaded file size (2,097,152 bytes), then compare the displayed hash to `shasum -a 256 ~/Downloads/<filename>.bin` on macOS (replace the placeholder with the actual file name). A checksum is not a guarantee of a consistent point-in-time snapshot or a verified restore.
- The backup may contain private radio settings and channel information. Do not commit it, its export, or its fingerprint to a public repository. Keep the original official backup until the new workflow is physically verified. A local download request can be blocked by browser settings; check that the file actually arrived.

## Safety boundaries and implementation

- Web Serial opens 115200 baud, 8N1, no flow control. The documented wake sequence is followed by H (handshake), V (version), R (read), and Q (exit). No other framed command is permitted.
- Firmware versions outside 9.0–9.4 are rejected before memory reads. This is a conservative compatibility gate, not proof that every firmware in that range is compatible.
- In channel mode R requests are bounded to the CHXB stored channel table at 0x1F0000 and the 184-byte WXZN zone-name table at 0x1F8000. In explicit backup mode they are bounded to 0x000000–0x1FFFFF, with a matching 2 MiB chip capacity required. Both use at most 256 bytes per request. Other addresses, including firmware, are prohibited.
- Checksums, headers, lengths and channel count are validated. The channel header is re-read to detect changes during transfer; this does not guarantee an atomic snapshot. A successful read must also acknowledge Q and close the port before replacing the workspace or downloading the backup.
- An absent stored CHXB table is rejected; default firmware channels and radio-wide settings are not synthesized.
- The protocol implementation uses independently written JavaScript and interoperable format facts from the [WaveX CHIRP driver pinned to 0463390506746fd77958dd9b52572046c4eb5f50](https://github.com/uv32-wavex/wavex-uv32/blob/0463390506746fd77958dd9b52572046c4eb5f50/chirp/wavex_uv32.py). The [firmware protocol handler at the same commit](https://github.com/uv32-wavex/wavex-uv32/blob/0463390506746fd77958dd9b52572046c4eb5f50/src/main.c) documents H chip identity and the R external-memory boundary. AnalogFoundry retains its MIT license; upstream driver code (GPL-3.0-or-later) and firmware are not bundled.

Run `node --test tests/*.test.js` (Node.js 20+) for the synthetic protocol simulator, Web Streams adapter and mocked CPS integration tests. 0.5.0 real browser and hardware validation remain outstanding. No private backup or decoded channel data is checked in.
