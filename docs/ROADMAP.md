# Hardware integration roadmap

1. Identify exact UV-32 hardware and firmware revision; document supported programming cable and protocol.
2. Review available licensed upstream implementations and identify the actual memory map and safe programming boundaries.
3. Implement a separate device adapter with explicit model identification and read-only backup first.
4. Decode and compare a known-good backup against settings displayed on the radio.
5. Test on a recoverable device; preserve factory calibration and protected regions. Do not enable writes until verified.
6. Add write confirmation, backup, read-back verification and recovery documentation.
7. Add a desktop wrapper if native serial access is required; validate macOS ARM64 and other platforms separately.

0.3.0 adds offline parsing of WaveX full-memory backups and CSV export. See [WaveX backup import](WAVEX-BACKUP.md).

0.4.0 adds an experimental direct USB adapter for stored channel and zone tables only. See [USB read instructions](WAVEX-USB.md). Automated simulator and mocked browser integration tests are available; the owner reported successful live channel/zone reading and CSV export after updating WaveX (exact firmware version not supplied). No write, erase, restore, transmit or firmware commands are implemented. Any future write support requires a separate, validated milestone.

0.5.0 adds a separate read-only 2 MiB external-memory backup action, firmware and flash identity, progress/cancellation, SHA-256 fingerprint and contextual connection diagnostics. Other memory sizes and firmware versions remain gated. Physical backup testing is pending; no restore or write commands exist.
