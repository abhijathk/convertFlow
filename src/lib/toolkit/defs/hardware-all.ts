// The final Hardware & Electronics section: every calculator merged into a few grouped tools.
import type { ToolDef } from '../types';
import { mergeTools } from '../combine';
import { numberSystems, hexTools } from './hardware';
import { electronicsTools, computerHardwareTools } from './hardware2';
import { digitalTools, analogTools, powerTools, rfTools, mcuTools, componentTools, displayMemory, hwReference } from './hardware3';

const base = (id: string, name: string, description: string, keywords: string[]) => ({ id, name, description, icon: 'chip', keywords, category: 'hardware' as const, audience: 'consumer' as const });

const digital = mergeTools(base('digital-embedded', 'Digital Logic, Number Systems & Embedded', 'Number-base conversion, bitwise maths, floats and checksums; Boolean logic with truth tables and Karnaugh maps; register decoding, Intel HEX, and microcontroller timer, baud-rate, I²C and crystal helpers.', ['hex', 'binary', 'bitwise', 'crc', 'truth table', 'karnaugh', 'intel hex', 'timer', 'baud', 'i2c']), [
  { group: 'Number systems & bits', tool: numberSystems }, { group: 'Hex tools & checksums', tool: hexTools }, { group: 'Logic & registers', tool: digitalTools }, { group: 'Microcontroller', tool: mcuTools }, { group: 'Microcontroller', tool: electronicsTools, modes: ['adc', 'pwm'] }, { group: 'Microcontroller', tool: computerHardwareTools, modes: ['uart'] }]);
const circuits = mergeTools(base('circuit-design', 'Circuits, Filters & Sensors', 'Ohm’s law, dividers, series/parallel, RC/RL, resonance, 555 timers, wire voltage drop, op-amps, filters, transistor switches and thermistor/RTD/strain-gauge conversions.', ['ohm', 'divider', 'rc', 'resonance', '555', 'op amp', 'filter', 'thermistor']), [
  { group: 'Basics', tool: electronicsTools, modes: ['ohm', 'led', 'divider', 'combine', 'rc', 'react', 't555', 'vdrop'] }, { group: 'Analog design', tool: analogTools }]);
const components = mergeTools(base('components-wiring', 'Components, Codes & Wiring', 'Resistor colour codes and standard values, capacitor and SMD codes, resistor pairs, capacitor charging, wire gauge and PCB trace width.', ['resistor color code', 'e series', 'capacitor code', 'smd', 'awg', 'trace width']), [
  { group: 'Resistors', tool: electronicsTools, modes: ['rcode', 'estd'] }, { group: 'Codes & passives', tool: componentTools }, { group: 'Wire & PCB', tool: electronicsTools, modes: ['awg', 'trace'] }]);
const power = mergeTools(base('power-batteries', 'Power, Batteries & Energy', 'Regulators and heat sinks, switching converters, AC and three-phase power, transformers, battery life and packs, solar sizing, PSU and UPS sizing.', ['power supply', 'battery', 'ups', 'psu', 'buck', 'solar']), [
  { group: 'Power electronics', tool: powerTools }, { group: 'Battery life', tool: electronicsTools, modes: ['battery'] }, { group: 'PC power', tool: computerHardwareTools, modes: ['psu', 'ups'] }]);
const rf = mergeTools(base('rf-signals', 'RF, Signals & Antennas', 'VSWR, path loss, link budgets, antenna and coax lengths, microstrip impedance, decibels and wavelength.', ['rf', 'vswr', 'antenna', 'decibel', 'wavelength']), [
  { group: 'RF & antennas', tool: rfTools }, { group: 'Signal units', tool: electronicsTools, modes: ['db', 'wave'] }]);
const pc = mergeTools(base('pc-hardware', 'PC Hardware: Storage, Memory, Display & Network', 'RAID capacity, transfer time, cache geometry, video bit rate, CPU time, display PPI, DDR and PCIe bandwidth, SSD endurance and electricity cost.', ['raid', 'transfer time', 'cache', 'ppi', 'ddr', 'pcie', 'ssd']), [
  { group: 'Storage & performance', tool: computerHardwareTools, modes: ['raid', 'transfer', 'cache', 'video', 'cpu'] }, { group: 'Display, memory & cost', tool: displayMemory }]);

export const hardwareFinal: ToolDef[] = [digital, circuits, components, power, rf, pc, hwReference];
