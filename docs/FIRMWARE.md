# AnalogFoundry firmware development — UV-32

AnalogFoundry is an independent analog-radio project. RadioFoundry provides the architectural inspiration (portable core, model-specific hardware, CPS and a future installer), and the MIT-licensed CRC routine adapted to the device adapter. For UV-32 hardware we use the GPL-3.0 WaveX 9.3 firmware, whose FT32F072 Cortex-M0 target and BK4819-compatible RF drivers are materially different from RadioFoundry's existing targets. The firmware is a separate work under GPL-3.0; the CPS is MIT.

## Firmware source and changes

The vendored `firmware/uv32/src/` source is based on [WaveX UV-32 commit a736076e496137912be3c853c1ba0926e3cafc95](https://github.com/uv32-wavex/wavex-uv32/tree/a736076e496137912be3c853c1ba0926e3cafc95). Read the upstream README and GPL license for credit, original behavior, build instructions, and important limitations. This project changes the label to AF-UV in selected screen text, adds AF to the reserved bytes of the 9.3 serial version response, and sets the upstream receive-only build flag. It preserves the original flash layout, bootloader boundary, calibration logic, firmware protocol and upstream copyright. No stock vendor firmware is included.

RadioFoundry reference source: [pinned upstream d7e27d9a07eb6134337a75164fc115967e64aca7](https://github.com/RadioFoundry/RadioFoundry/tree/d7e27d9a07eb6134337a75164fc115967e64aca7). A complete RadioFoundry port is not included; its firmware does not currently support the UV-32 platform. Other board ports require additional model-specific engineering.

## Build (developers only)

On a Mac with Homebrew already installed, install LLVM with `brew install llvm lld`. From this repository's root run `sh tools/build-uv32.sh`. On Ubuntu install clang, lld and llvm first. The compiler and linker are provided by LLVM; upstream specifies clang 18 for reproducibility. The wrapper retains the upstream 120 KiB size check and copies a successfully built .bin into build/uv32. It does not run any flasher. Builds are not hardware validation.

**Do not flash this development build.** The factory loader must never be overwritten. WaveX documents that the stock UV-32 firmware cannot presently be fully backed up/restored; returning to factory firmware may be impossible. The project's build is receive-only until board and RF tests pass. RadioFoundry images for DM-32UV, DM-1701 or other radios are not UV-32 images.

## CPS read-only experiment

Use the Device lab from the existing web editor. It uses the documented WaveX 9.3 website protocol (115200, H/V/R/Q only) and checks reply CRCs. Only connect a radio already running WaveX 9.3 or the AF-UV development backend. The device must be idle on the home screen. The adapter reads the custom-channel and zone tables only and does NOT read stock Baofeng memory, edit radio memory, retrieve built-in channels, back up firmware/calibration, or flash. The raw export is the custom channel header + records + zone block (not a restore image).

Save raw first. Editable JSON is an approximation: inherited global tones, power and modulation, native slot gaps, and other device state may not transfer exactly to the existing editor or CHIRP. Unsupported or malformed tables fail closed. No writer is included.

## Supported devices

| Target | Firmware source | CPS |
| --- | --- | --- |
| Baofeng UV-32 WaveX 9.3 | Upstream backend, development port; not verified | Experimental custom channel read |
| Baofeng UV-32 factory firmware | Not implemented | Existing offline workspace only |
| UV-5R, UV-K5 and other analog radios | Not implemented | Generic offline workspace only |

## Release gate

1. Cross-compile release source with the pinned compiler; check image size and startup vectors.
2. Confirm exact physical board, chip, firmware and USB interface; document differences.
3. Validate recovery on a spare/recoverable radio before making an installer.
4. Confirm display/keys, receiver, squelch, tones, scan, battery and power management.
5. Match saved channel tables and codeplug values against the radio.
6. Test firmware/flash interruption separately; obtain a verified recovery route.
7. Bench-test transmit into a suitable load and measure RF operation before enablement. Do not transmit without authorization.
8. Implement writes as separate model-aware transactions with backup, validation, readback, and recovery.

No public stable radio release or hardware compatibility claim is made.
