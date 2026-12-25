# WaveX compatibility (experimental)

WaveX is third-party firmware for the Baofeng UV-32. Its dedicated CHIRP driver
documents a 115200-baud link and a version handshake. AnalogFoundry's initial
integration is a **read-only identity probe**, not a radio programmer.

## Before connecting

- Keep the UV-32 powered on at its WaveX home screen.
- Insert the CH340 programming cable fully.
- Close CHIRP and any browser CPS connected to the cable.
- On macOS, the cable may appear as `/dev/cu.usbserial-110`.
- Install PySerial in your existing virtual environment: `python -m pip install pyserial`.

## Test (no radio-memory reads or writes)

```sh
python tools/wavex_probe.py --port /dev/cu.usbserial-110
```

This sends the WaveX handshake (`H`), version inquiry (`V`) and exit
(`Q`) commands, preceded by the upstream protocol's sync bytes. It does
**not** send erase (`E`) or memory-write (`W`) commands. Opening and
closing the link does still transmit serial data.

It requires a compatible WaveX protocol; the upstream CHIRP driver says
WaveX 9.0+. If an identity check fails, do not retry programming or flash
anything based on this probe alone.

## Upstream references

- Firmware: https://github.com/uv32-wavex/wavex-uv32
- CHIRP driver: https://github.com/uv32-wavex/wavex-uv32/blob/main/chirp/wavex_uv32.py
- Official CPS: https://wavexradio.com/uv32/cps/

The upstream WaveX code is GPL-3.0. Review licensing before incorporating
its source into a distributed AnalogFoundry application. This probe is
an independently written, small implementation of the documented wire
protocol; the full WaveX CHIRP driver is **not** included.

Radio configuration backup, channel decoding, and writing are not implemented
by this probe. Keep using WaveX's official CPS or its WaveX CHIRP module to
make independent backups before experimenting.
