# Offline WaveX backup import (0.3.0)

## Workflow

1. Create a full memory backup with the official WaveX CPS. Use its read/backup action, not its firmware flasher or restore action.
2. Keep the untouched backup separately. A memory backup can include personal data, including channel lists and radio settings.
3. Open AnalogFoundry's `index.html` and select **Import WaveX backup (.bin)**.
4. Inspect channel slots, zone filters, frequencies, tones, modes and power settings.
5. Select **Save JSON** for an editable offline workspace, or **Export CHIRP CSV** for common channel fields.

The app reads the entire file into browser memory but only interprets the channel and zone tables. It stores the decoded workspace in browser local storage (when available). The original memory file is not retained or transmitted. JSON workspace files and CSV exports may still contain private channel names and frequencies; treat them as private.

## Supported format

The target is a full 2,097,152-byte memory image from a WaveX UV-32 with a stored channel list. The parser identifies the layout by size and table signatures; it cannot determine the installed firmware version from those markers alone. It checks the channel header and bounds, skips erased/empty slots and retains physical location numbers. A present zone table is checked by signature; an entirely erased zone table is treated as unnamed. Invalid input leaves the existing workspace unchanged.

- Stored channel table: CHXB at 0x1F0000; 16-byte header; up to 1000 records of 28 bytes.
- Zone names: WXZN at 0x1F8000; up to 15 12-byte names.
- Channel values include RX frequency, signed shift, listen-only, modulation, power selector, scan exclusion, TX/RX CTCSS or DCS and polarity.
- If RX tone follows the radio-wide setting, the workspace records that flag rather than assuming a particular global setting. A shared DCS code is used for both sides when applicable.
- All named zones are retained even if empty; zone zero is unassigned.

Stock firmware images, firmware binaries, backups without a stored CHXB table, and other memory sizes are rejected. The app does not synthesize a default firmware channel list. A backup with unknown record or table fields may be rejected or produce a warning. No calibration, texts, location history, settings outside the channel lists or other regions are decoded.

## CSV interoperability

The CSV exporter uses standard CHIRP headers, original location numbers (including gaps), explicit receive-only (off), signed offsets and absolute split frequencies where appropriate. It writes standard cross-tone arrows (for example `->Tone`) and preserves Auto mode. Actual support for any mode depends on the receiving driver.

CHIRP's common CSV format does not preserve native WaveX zones, empty zones, radio-wide RX tone inheritance, or the radio-default power selector. Comments describe those fields for reference, but do not restore them. The exporter encodes power using nominal identifiers in the reference WaveX CHIRP driver: Low 1W, Mid 5W, High 10W, and Radio's setting 8W. These are not measured transmitter output levels; 8W is a driver mapping, not the actual radio-wide power. A generic CSV export is not a complete codeplug or a firmware backup. The JSON workspace retains decoded metadata and the original binary remains the authoritative backup. No firmware or radio image generator is implemented.

## Licensing and references

AnalogFoundry's original JavaScript implementation is distributed under its existing MIT license. It implements the interoperable file-format facts described by the upstream [WaveX CHIRP driver at commit 0463390506746fd77958dd9b52572046c4eb5f50](https://github.com/uv32-wavex/wavex-uv32/blob/0463390506746fd77958dd9b52572046c4eb5f50/chirp/wavex_uv32.py). WaveX and its CHIRP driver have their own GPL license notices; neither their source code nor firmware binaries are bundled. See [WaveX upstream](https://github.com/uv32-wavex/wavex-uv32) and the [official CPS](https://wavexradio.com/uv32/cps/).

All checked-in test data is synthetic, created in memory. No user radio backup, exported channel list or other private data belongs in the repository.

## Development checks

From the repository root on Node.js 20 or later:

```sh
node --test tests/*.test.js
```

The test suite checks layout decoding, malformed inputs, sparse slots, tone flags, CSV round trips and mocked CPS integration. Direct browser/device validation is still required before a stable release. The offline importer does not use serial. The separate 0.4.0 [USB reader](WAVEX-USB.md) is read-only.
