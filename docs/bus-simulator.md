# Vehicle & Hardware Bus Simulators

Open **Tools → Hardware & Electronics → Vehicle & Hardware Bus Simulators**. The simulator runs locally. The **Calculators & decoders** tab retains the existing timing, load, signal and frame calculators.

## Try a sequence

Select **OBD-II** and paste the two lines below. These are simulated responses without transport headers.

```text
41 0D 28
41 0D 46
```

The preview shows 40 and 70 km/h. Step through the records or choose an interval and press **Run simulation**. Loop repeats the sequence until paused. Browser timers are approximate. They do not model hardware arbitration or real-time bus timing.

## Test a streaming adapter

Use [Web Serial](https://developer.chrome.com/docs/capabilities/serial) on localhost or HTTPS in a supported desktop browser. Choose a protocol, match the adapter's documented serial settings, select its output format, then press **Connect USB** and choose the port. The baud rate refers to the serial connection to the adapter.

| Adapter output | Expected input |
| --- | --- |
| Text lines | Same format as the selected editor, one record per CR or LF. For example, CAN accepts `123#11 22`. |
| Binary | Fixed-length records starting on the first byte. Modbus RTU requires the complete record including CRC. Other protocols may need an ID or transport header supplied in the editor. |
| SLCAN | Classic CAN data frames with t or T and optional four-digit timestamp. Select CAN, J1939 or NMEA 2000. |
| NMEA 0183 | Dollar-prefixed sentences with a checksum. Select NMEA 0183. |

The app only reads from the selected port. An adapter must already be streaming. USB devices that require proprietary drivers, polling or setup messages may provide no data. A generic USB serial cable does not convert physical CAN, LIN, I²C or SPI signals. Use an appropriate adapter for the bus.

Use **Edit** on a trace record to load its decoded input into the simulator. Changes stay local. The trace distinguishes USB and simulated records, and exports the last 200 normalised records as JSONL. This is not a lossless capture of the wire data. Export before leaving the simulator. Disconnect closes the port. No trace is saved automatically.

## Scope

The 20 profiles perform the operations described under each profile. CAN FD checks length and DLC. ISO-TP inspects individual classic frames. UDS handles selected response types. NMEA 2000 displays header fields. LIN and J1708 generate checksums. RS-232 and RS-485 use logical 8N1 framing. These are selected protocol functions, without a full vehicle network, ECU emulator or hardware transmission.
