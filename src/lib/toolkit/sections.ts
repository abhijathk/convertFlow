import type { ToolCategory } from './types';

export interface SectionInfo { tagline: string; blurb: string; accent: string }

/** Copy and accent colour for each section banner. */
export const SECTIONS: Record<ToolCategory, SectionInfo> = {
  llm: { tagline: 'Count tokens, compare model costs and preview prompts.', blurb: 'Count tokens across tokenizers, price a run across 40+ models, size GPU memory for fine-tuning and preview the exact chat template a model expects.', accent: '#c9922f' },
  dataprep: { tagline: 'Check JSONL, remove duplicates and split training data.', blurb: 'Validate and repair JSONL, convert between OpenAI, Anthropic, Alpaca and ShareGPT, de-duplicate, split, redact PII and check for benchmark contamination.', accent: '#2f9e8f' },
  text: { tagline: 'Clean up text, compare versions and sort lines.', blurb: 'Count, clean, convert case, sort lines, diff, extract, encrypt and format text — all live as you type.', accent: '#5b8def' },
  data: { tagline: 'Explore tables, convert formats and chart your data.', blurb: 'View, clean, convert and chart tabular data, reformat JSON, query it with JSONPath and generate SQL or TypeScript from it.', accent: '#3aa675' },
  developer: { tagline: 'Format code, test regular expressions and decode URLs.', blurb: 'Encoders, regex, URLs, cURL, JWT, cron, IP and subnet maths, formatters and playgrounds for quick experiments.', accent: '#8b6fd6' },
  utilities: { tagline: 'Calculate dates, make QR codes and set timers.', blurb: 'Units, dates, money, maths, QR codes and barcodes, time zones, random generators and timers for everyday jobs.', accent: '#d9822b' },
  units: { tagline: 'Convert measurements across common and specialised units.', blurb: 'Length, mass, temperature, pressure, energy, power, data, electricity, radiation, flow, light, sound and the kitchen — with every other unit shown beside your answer.', accent: '#2f8fd1' },
  print: { tagline: 'Make printable worksheets, calendars and classroom games.', blurb: 'Graph, lined, music and handwriting paper, calendars and timetables, mazes, word searches and bingo cards as crisp PDFs, plus a spinner wheel, team and seating makers, Secret Santa, tier lists and brackets.', accent: '#c4793a' },
  making: { tagline: 'Inspect 3D models, preview G-code and estimate print costs.', blurb: 'View, measure and convert STL, OBJ, GLB, 3MF and PLY models, preview G-code layer by layer, turn photos into lithophanes and price a print — with pattern makers for beads, stitches and bricks.', accent: '#3f9e6f' },
  security: { tagline: 'Create passwords, verify hashes and encrypt files.', blurb: 'Generate strong passwords, create keys, hash and encrypt files and text. Randomness comes from your browser; nothing is sent anywhere.', accent: '#d4566a' },
  business: { tagline: 'Create invoices and calculate payments, margins and interest.', blurb: 'Invoices and receipts as PDF, plus mortgage, loan, investment, retirement, tax and debt calculators, margins and pay.', accent: '#2a9d8f' },
  files: { tagline: 'Inspect files, compare contents and manage archives.', blurb: 'Inspect real file types and checksums, open and create ZIPs, compare files, find duplicates and batch-rename.', accent: '#7f8c9a' },
  design: { tagline: 'Build palettes, pair fonts and generate CSS effects.', blurb: 'Palettes, gradients, shadows, patterns and glass cards with copy-ready CSS, plus contrast checks and SVG tools.', accent: '#c05fb4' },
  pdf: { tagline: 'Merge, split, compress and sign PDF documents.', blurb: 'Merge, split, reorder, compress, stamp, protect, sign, redact and convert — the file never leaves your device.', accent: '#d9534f' },
  images: { tagline: 'Resize, convert and compress images in batches.', blurb: 'Resize and compress in bulk, edit photos, strip location data, build favicons and social cards, and turn images into code.', accent: '#3fa7d6' },
  media: { tagline: 'Trim video, edit audio and make GIFs.', blurb: 'Trim, convert and compress video, make GIFs, edit audio, record your mic, webcam or screen, and generate tones.', accent: '#e07b39' },
  hardware: { tagline: 'Convert number systems and explore digital circuits.', blurb: 'Number systems, bitwise maths, floats, checksums and Intel HEX; logic with truth tables and K-maps; resistor and capacitor codes, filters, op-amps, regulators, converters, batteries and solar; RF links, microcontroller timers, sensors, PC hardware and pinout references.', accent: '#e76f51' },
  chemistry: { tagline: 'Balance equations, calculate molar mass and explore elements.', blurb: 'Molar mass, equation balancing, solutions and pH, titrations, gas laws, thermochemistry, electrochemistry, the periodic table and more — each answer shows its formula.', accent: '#2a9d8f' },
  physics: { tagline: 'Explore motion, waves and circuits with live simulations.', blurb: 'Pendulums, springs, collisions, orbits, waves, circuits, optics, thermodynamics and relativity — real-time simulations with live graphs, readouts and the theory behind each one.', accent: '#4f8cff' },
  mathlab: { tagline: 'Plot functions, explore distributions and test models.', blurb: 'Fractals, differential equations, chaos, Fourier and signal tools, optimisation, machine-learning visualisers, random walks and the statistics behind them.', accent: '#a366e0' },
  social: { tagline: 'Check character limits, format posts and build threads.', blurb: 'Check character limits, split long posts into threads, format captions and tidy hashtags.', accent: '#4c9be8' },
};
