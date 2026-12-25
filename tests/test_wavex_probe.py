"""Unit tests for read-only WaveX framing; no radio required."""
import importlib.util
from pathlib import Path
import unittest

SPEC = importlib.util.spec_from_file_location(
    "wavex_probe", Path(__file__).resolve().parents[1] / "tools" / "wavex_probe.py"
)
probe = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(probe)


class FramingTests(unittest.TestCase):
    def test_crc_standard_vector(self):
        self.assertEqual(probe.crc16_xmodem(b"123456789"), 0x31C3)

    def test_hello_frame(self):
        data = probe.frame("H")
        self.assertEqual(data[:2], b"\x5a\xa5")
        self.assertEqual(data[2:8], b"H\x00\x00\x00\x00\x00")
        self.assertEqual(data[-2:], probe.crc16_xmodem(data[2:-2]).to_bytes(2, "big"))

    def test_reject_multi_command(self):
        with self.assertRaises(ValueError):
            probe.frame("RW")


if __name__ == "__main__":
    unittest.main()
