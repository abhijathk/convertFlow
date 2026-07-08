import type { UtilityToolModule, UtilityPayload, UtilityResult } from '../types';

// ── JSON Schema inferencer ───────────────────────────────────────────────────
// Infers a draft-07-style JSON Schema from a JSONL file or a JSON array by
// merging the observed shape of every record. Tracks required vs optional
// object keys, unions of scalar types, enums for small closed value sets, and
// recurses into nested objects and arrays.

type JsonType = 'string' | 'number' | 'integer' | 'boolean' | 'null' | 'object' | 'array';

interface ShapeNode {
  types: Set<JsonType>;
  // object bookkeeping
  keyCounts: Map<string, number>;   // key → how many objects had it
  props: Map<string, ShapeNode>;
  objectCount: number;              // how many objects contributed
  // array element shape (merged across all elements of all arrays)
  items?: ShapeNode;
  // scalar value tracking for enum detection
  values: Set<string | number | boolean>;
  valuesOverflow: boolean;
  total: number;                    // total samples that reached this node
}

function newNode(): ShapeNode {
  return {
    types: new Set(),
    keyCounts: new Map(),
    props: new Map(),
    objectCount: 0,
    values: new Set(),
    valuesOverflow: false,
    total: 0,
  };
}

const ENUM_MAX = 12;

function typeOf(value: unknown): JsonType {
  if (value === null) return 'null';
  if (Array.isArray(value)) return 'array';
  const t = typeof value;
  if (t === 'number') return Number.isInteger(value as number) ? 'integer' : 'number';
  if (t === 'boolean') return 'boolean';
  if (t === 'object') return 'object';
  return 'string';
}

function observe(node: ShapeNode, value: unknown): void {
  node.total++;
  const t = typeOf(value);
  node.types.add(t);

  if (t === 'object') {
    node.objectCount++;
    const obj = value as Record<string, unknown>;
    for (const [k, v] of Object.entries(obj)) {
      node.keyCounts.set(k, (node.keyCounts.get(k) ?? 0) + 1);
      let child = node.props.get(k);
      if (!child) { child = newNode(); node.props.set(k, child); }
      observe(child, v);
    }
  } else if (t === 'array') {
    if (!node.items) node.items = newNode();
    for (const el of value as unknown[]) observe(node.items, el);
  } else if (t === 'string' || t === 'boolean' || (t === 'integer' || t === 'number')) {
    if (!node.valuesOverflow) {
      node.values.add(value as string | number | boolean);
      if (node.values.size > ENUM_MAX) { node.valuesOverflow = true; node.values.clear(); }
    }
  }
}

function typesToSchemaType(types: Set<JsonType>): string | string[] {
  // Collapse integer+number → number for the type field.
  const arr = [...types];
  const hasInt = arr.includes('integer');
  const hasNum = arr.includes('number');
  let out = arr.filter(t => !(t === 'integer' && hasNum));
  if (hasInt && !hasNum) out = out; // keep integer
  return out.length === 1 ? out[0] : out.sort();
}

function toSchema(node: ShapeNode): Record<string, unknown> {
  const schema: Record<string, unknown> = {};
  const typeField = typesToSchemaType(node.types);
  if (node.types.size > 0) schema.type = typeField;

  // enum: only when every non-null sample was a tracked scalar and the set is small
  const scalarOnly = [...node.types].every(t => t === 'string' || t === 'integer' || t === 'number' || t === 'boolean');
  if (scalarOnly && !node.valuesOverflow && node.values.size > 1 && node.values.size <= ENUM_MAX) {
    schema.enum = [...node.values].sort((a, b) =>
      String(a) < String(b) ? -1 : String(a) > String(b) ? 1 : 0);
  }

  if (node.types.has('object') && node.props.size > 0) {
    const properties: Record<string, unknown> = {};
    const required: string[] = [];
    // Stable key order: required (alphabetical) first is overkill; keep insertion order.
    for (const [k, child] of node.props) {
      properties[k] = toSchema(child);
      if ((node.keyCounts.get(k) ?? 0) === node.objectCount && node.objectCount > 0) {
        required.push(k);
      }
    }
    schema.properties = properties;
    if (required.length > 0) schema.required = required;
  }

  if (node.types.has('array') && node.items) {
    schema.items = toSchema(node.items);
  }

  return schema;
}

export interface SchemaInferResult {
  recordCount: number;
  invalidLines: number;
  topLevelKeys: number;
  schema: Record<string, unknown>;
  schemaJson: string;
}

const schemaInferencer: UtilityToolModule = {
  id: 'schema-inferencer',
  name: 'JSON Schema Inferencer',
  category: 'data',
  run(payload: UtilityPayload): UtilityResult {
    const text = payload.input.trim();
    if (!text) return { ok: false, error: 'Input is empty.' };

    const records: unknown[] = [];
    let invalidLines = 0;

    // Accept a JSON array or JSONL. Try array-parse first only when it looks
    // like one (starts with '['); otherwise treat as line-delimited.
    if (text.startsWith('[')) {
      try {
        const arr = JSON.parse(text);
        if (Array.isArray(arr)) records.push(...arr);
        else records.push(arr);
      } catch {
        return { ok: false, error: 'Input starts with "[" but is not a valid JSON array.' };
      }
    } else {
      for (const line of text.split('\n')) {
        if (!line.trim()) continue;
        try {
          records.push(JSON.parse(line));
        } catch {
          invalidLines++;
        }
      }
    }

    if (records.length === 0) {
      return { ok: false, error: invalidLines > 0 ? `No parseable records (${invalidLines} invalid lines).` : 'No records found.' };
    }

    const root = newNode();
    for (const r of records) observe(root, r);

    const schemaBody = toSchema(root);
    const schema: Record<string, unknown> = { $schema: 'http://json-schema.org/draft-07/schema#', ...schemaBody };

    const data: SchemaInferResult = {
      recordCount: records.length,
      invalidLines,
      topLevelKeys: root.props.size,
      schema,
      schemaJson: JSON.stringify(schema, null, 2),
    };
    return { ok: true, data };
  },
};

export default schemaInferencer;
