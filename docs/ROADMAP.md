# Hardware integration roadmap

1. Identify exact UV-32 hardware and firmware revision; document supported programming cable and protocol.
2. Review available licensed upstream implementations and identify the actual memory map and safe programming boundaries.
3. Implement a separate device adapter with explicit model identification and read-only backup first.
4. Decode and compare a known-good backup against settings displayed on the radio.
5. Test on a recoverable device; preserve factory calibration and protected regions. Do not enable writes until verified.
6. Add write confirmation, backup, read-back verification and recovery documentation.
7. Add a desktop wrapper if native serial access is required; validate macOS ARM64 and other platforms separately.

No hardware adapter or firmware image is included in v0.1.0.
