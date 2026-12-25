#!/usr/bin/env python3
"""Read-only WaveX UV-32 identity probe.

Based on the public WaveX CHIRP protocol documentation/source. No memory writes,
erases, firmware updates, or channel modifications are implemented.
"""
import argparse
import struct
import sys
import time

import serial

ACK = 0x06
NAK = 0x15


def crc16_xmodem(data: bytes) -> int:
    crc = 0
    for byte in data:
        crc ^= byte << 8
        for _ in range(8):
            crc = ((crc << 1) ^ 0x1021 if crc & 0x8000 else crc << 1) & 0xFFFF
    return crc


def frame(command: str, address: int = 0, data: bytes = b"") -> bytes:
    if len(command) != 1 or not command.isascii():
        raise ValueError("One ASCII command letter required")
    body = command.encode("ascii") + address.to_bytes(3, "big") + struct.pack(">H", len(data)) + data
    return b"\x5a\xa5" + body + struct.pack(">H", crc16_xmodem(body))


def read_byte(port, deadline: float):
    while time.monotonic() < deadline:
        chunk = port.read(1)
        if chunk:
            return chunk[0]
    return None


def wait_ack(port, seconds: float):
    deadline = time.monotonic() + seconds
    while time.monotonic() < deadline:
        value = read_byte(port, deadline)
        if value in (ACK, NAK) or value is None:
            return value
    return None


def read_exact(port, count: int, seconds: float):
    output = bytearray()
    deadline = time.monotonic() + seconds
    while len(output) < count and time.monotonic() < deadline:
        output.extend(port.read(count - len(output)))
    return bytes(output) if len(output) == count else None


def hush(port):
    quiet = 0
    deadline = time.monotonic() + 3.0
    while quiet < 6 and time.monotonic() < deadline:
        quiet = 0 if port.read(256) else quiet + 1


def ask_version(port):
    for _ in range(5):
        hush(port)
        port.reset_input_buffer()
        port.write(frame("V"))
        answer = wait_ack(port, 1.0)
        if answer == NAK:
            raise RuntimeError("Radio refused WaveX version command")
        if answer == ACK:
            version = read_exact(port, 7, 1.0)
            if version and 8 <= version[0] < 30 and version[1] < 100 and version[5:7] == b"\x00\x00":
                return version
    raise RuntimeError("WaveX version could not be validated")


def probe(path):
    print(f"Opening {path} at 115200 baud...")
    with serial.Serial(path, 115200, timeout=0.05, write_timeout=2,
                       rtscts=False, dsrdtr=False) as port:
        greeted = False
        try:
            for attempt in range(1, 13):
                port.reset_input_buffer()
                port.write(b"\xff" * 2048)
                port.write(frame("H"))
                if wait_ack(port, 1.4) == ACK and read_exact(port, 4, 0.5):
                    greeted = True
                    break
                print(f"Handshake attempt {attempt}/12...")
            if not greeted:
                raise RuntimeError("No verified WaveX handshake (check cable, home screen and firmware)")
            version = ask_version(port)
            print(f"WaveX firmware detected: {version[0]}.{version[1]}")
            print("Read-only version probe completed; no configuration was changed.")
        finally:
            if greeted:
                try:
                    port.reset_input_buffer()
                    port.write(frame("Q"))
                    wait_ack(port, 0.6)
                except serial.SerialException:
                    pass


def main():
    parser = argparse.ArgumentParser(description="Read-only WaveX UV-32 identity test")
    parser.add_argument("--port", required=True, help="e.g. /dev/cu.usbserial-110")
    args = parser.parse_args()
    try:
        probe(args.port)
    except (RuntimeError, serial.SerialException, OSError) as exc:
        print(f"Probe failed: {exc}", file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
