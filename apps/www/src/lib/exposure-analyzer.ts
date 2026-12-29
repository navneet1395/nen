import type { TlsProbeResult } from "./tls-probe";

export const MAX_SCAN_TEXT_BYTES = 262_144; // 256 KB

export type SensitiveCategory = "auth" | "pii_phi" | "pci" | "ai_prompt";

export type ExposureParseErrorCode =
  | "INPUT_TOO_LARGE"
  | "INVALID_SPEC"
  | "MISSING_INPUT";

export class ExposureParseError extends Error {
  readonly status: 400;
  readonly code: ExposureParseErrorCode;

  constructor(code: ExposureParseErrorCode, message: string) {
    super(message);
    this.name = "ExposureParseError";
    this.status = 400;
    this.code = code;
  }
}

export interface ExposureFinding {
  id: string;
  source: "openapi" | "log";
  category: SensitiveCategory;
  location: string;
  field: string;
  sample: string;
  severity: "high" | "critical";
  recommendation: string;
}

export interface ScoreBreakdownItem {
  code: string;
  label: string;
  delta: number;
}

export interface ScanResult {
  targetUrl: string | null;
  tlsProbe: TlsProbeResult | null;
  readinessScore: number;
  scoreBreakdown: ScoreBreakdownItem[];
  exposures: ExposureFinding[];
  summary: {
    totalExposures: number;
    exposedCategories: SensitiveCategory[];
    exposedOpenApiRoutes: number;
    exposedLogFindings: number;
    openapiOperationsChecked: number;
    logLinesChecked: number;
  };
  scannedAt: string;
}

const CATEGORY_TOKENS: Record<SensitiveCategory, Set<string>> = {
  auth: new Set([
    "password",
    "passwd",
    "pwd",
    "secret",
    "token",
    "accesstoken",
    "refreshtoken",
    "idtoken",
    "apikey",
    "authorization",
    "auth",
    "bearer",
    "privatekey",
    "clientsecret",
    "sessionid",
    "cookie",
    "jwt",
    "pin",
    "otp",
    "mfacode",
    "credential",
    "credentials",
  ]),
  pii_phi: new Set([
    "ssn",
    "socialsecurity",
    "socialsecuritynumber",
    "dob",
    "dateofbirth",
    "birthdate",
    "email",
    "emailaddress",
    "phone",
    "phonenumber",
    "mobile",
    "address",
    "streetaddress",
    "passport",
    "driverlicense",
    "driverslicense",
    "nationalid",
    "mrn",
    "medicalrecord",
    "medicalrecordnumber",
    "diagnosis",
    "prescription",
    "patient",
    "patientid",
    "patientname",
    "healthplan",
    "insuranceid",
    "icd10",
    "phi",
    "pii",
    "taxid",
    "tin",
    "ein",
    "biometric",
  ]),
  pci: new Set([
    "cardnumber",
    "creditcard",
    "debitcard",
    "pan",
    "cvv",
    "cvc",
    "cvv2",
    "expiry",
    "expmonth",
    "expyear",
    "iban",
    "routingnumber",
    "accountnumber",
    "bankaccount",
    "swift",
    "bic",
    "cardholder",
    "stripetoken",
  ]),
  ai_prompt: new Set([
    "prompt",
    "systemprompt",
    "messages",
    "completion",
    "completions",
    "assistantmessage",
    "usermessage",
    "ragcontext",
    "embeddings",
    "trainingdata",
    "finetune",
    "llminput",
    "modelinput",
    "chathistory",
    "prompttext",
  ]),
};

function tokenizeFieldName(fieldName: string): string[] {
  const withSpaces = fieldName
    .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
    .replace(/[^a-zA-Z0-9]+/g, " ")
    .trim()
    .toLowerCase();
  if (!withSpaces) return [];
  const words = withSpaces.split(/\s+/);
  const compact = words.join("");
  const out = new Set<string>([compact, ...words]);
  for (let i = 0; i < words.length - 1; i++) {
    out.add(words[i] + words[i + 1]);
  }
  return Array.from(out);
}

export function classifySensitiveField(
  fieldName: string,
): SensitiveCategory | null {
  const tokens = tokenizeFieldName(fieldName);
  if (tokens.length === 0) return null;

  const order: SensitiveCategory[] = ["pci", "auth", "pii_phi", "ai_prompt"];
  for (const category of order) {
    const set = CATEGORY_TOKENS[category];
    for (const token of tokens) {
      if (set.has(token)) {
        return category;
      }
    }
  }
  return null;
}

export function redactValue(raw: string): string {
  const cleaned = raw.trim().replace(/^["']|["']$/g, "");
  if (cleaned.length <= 2) return "***";
  return `${cleaned.slice(0, 2)}***`;
}

// ---------------------------------------------------------------------------
// Real JSON + YAML parser (supports block & flow collections, scalars, errors)
// ---------------------------------------------------------------------------

interface YamlLine {
  lineNumber: number;
  indent: number;
  content: string;
}

function stripYamlComment(rawLine: string): string {
  let inSingle = false;
  let inDouble = false;
  for (let i = 0; i < rawLine.length; i++) {
    const ch = rawLine[i];
    if (ch === "'" && !inDouble) {
      if (inSingle && rawLine[i + 1] === "'") {
        i++;
        continue;
      }
      inSingle = !inSingle;
    } else if (ch === '"' && !inSingle) {
      if (ch === '"' && rawLine[i - 1] === "\\") {
        // Check escaped backslash count
        let bs = 0;
        let k = i - 1;
        while (k >= 0 && rawLine[k] === "\\") {
          bs++;
          k--;
        }
        if (bs % 2 === 1) continue;
      }
      inDouble = !inDouble;
    } else if (ch === "#" && !inSingle && !inDouble) {
      if (i === 0 || /\s/.test(rawLine[i - 1])) {
        return rawLine.slice(0, i);
      }
    }
  }
  if (inSingle || inDouble) {
    throw new ExposureParseError("INVALID_SPEC", "Unclosed quote in YAML input.");
  }
  return rawLine;
}

function parseYamlScalar(token: string): unknown {
  const trimmed = token.trim();
  if (!trimmed || trimmed === "null" || trimmed === "~") return null;
  if (trimmed === "true") return true;
  if (trimmed === "false") return false;

  if (trimmed.startsWith('"')) {
    if (!trimmed.endsWith('"') || trimmed.length < 2) {
      throw new ExposureParseError(
        "INVALID_SPEC",
        "Unclosed double-quoted string in YAML input.",
      );
    }
    try {
      return JSON.parse(trimmed);
    } catch {
      throw new ExposureParseError(
        "INVALID_SPEC",
        "Invalid escape sequence in double-quoted YAML string.",
      );
    }
  }

  if (trimmed.startsWith("'")) {
    if (!trimmed.endsWith("'") || trimmed.length < 2) {
      throw new ExposureParseError(
        "INVALID_SPEC",
        "Unclosed single-quoted string in YAML input.",
      );
    }
    return trimmed.slice(1, -1).replace(/''/g, "'");
  }

  if (/^-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][+-]?\d+)?$/.test(trimmed)) {
    const num = Number(trimmed);
    if (Number.isFinite(num)) return num;
  }

  return trimmed;
}

function parseFlowYaml(text: string): unknown {
  let idx = 0;
  const len = text.length;

  const skipWs = () => {
    while (idx < len && /\s/.test(text[idx])) idx++;
  };

  const parseValue = (): unknown => {
    skipWs();
    if (idx >= len) {
      throw new ExposureParseError(
        "INVALID_SPEC",
        "Unexpected end of YAML flow collection.",
      );
    }
    const ch = text[idx];
    if (ch === "{") return parseFlowMap();
    if (ch === "[") return parseFlowArray();
    if (ch === '"' || ch === "'") return parseQuoted();
    return parsePlainScalar(false);
  };

  const parseQuoted = (): string => {
    const quote = text[idx];
    const start = idx;
    idx++;
    while (idx < len) {
      const ch = text[idx];
      if (quote === "'") {
        if (ch === "'") {
          if (text[idx + 1] === "'") {
            idx += 2;
            continue;
          }
          idx++;
          return text.slice(start + 1, idx - 1).replace(/''/g, "'");
        }
        idx++;
      } else {
        if (ch === "\\") {
          idx += 2;
          continue;
        }
        if (ch === '"') {
          idx++;
          try {
            return JSON.parse(text.slice(start, idx));
          } catch {
            throw new ExposureParseError(
              "INVALID_SPEC",
              "Invalid double-quoted string in YAML flow value.",
            );
          }
        }
        idx++;
      }
    }
    throw new ExposureParseError(
      "INVALID_SPEC",
      "Unclosed quoted string in YAML flow collection.",
    );
  };

  const parsePlainScalar = (isKey: boolean): unknown => {
    const start = idx;
    while (idx < len) {
      const ch = text[idx];
      if (ch === "," || ch === "]" || ch === "}" || ch === "{" || ch === "[") {
        break;
      }
      if (ch === ":" && (idx + 1 >= len || /[\s,\]\}]/.test(text[idx + 1]))) {
        break;
      }
      if (isKey && ch === ":") break;
      idx++;
    }
    const raw = text.slice(start, idx).trim();
    if (!raw) {
      throw new ExposureParseError(
        "INVALID_SPEC",
        "Expected scalar value in YAML flow collection.",
      );
    }
    return isKey ? raw : parseYamlScalar(raw);
  };

  const parseFlowArray = (): unknown[] => {
    idx++; // '['
    const arr: unknown[] = [];
    skipWs();
    if (idx < len && text[idx] === "]") {
      idx++;
      return arr;
    }
    while (true) {
      skipWs();
      arr.push(parseValue());
      skipWs();
      if (idx >= len) {
        throw new ExposureParseError(
          "INVALID_SPEC",
          "Unclosed '[' in YAML flow sequence.",
        );
      }
      if (text[idx] === ",") {
        idx++;
        skipWs();
        if (idx < len && text[idx] === "]") {
          idx++;
          return arr;
        }
        continue;
      }
      if (text[idx] === "]") {
        idx++;
        return arr;
      }
      throw new ExposureParseError(
        "INVALID_SPEC",
        "Expected ',' or ']' inside YAML flow sequence.",
      );
    }
  };

  const parseFlowMap = (): Record<string, unknown> => {
    idx++; // '{'
    const obj: Record<string, unknown> = {};
    skipWs();
    if (idx < len && text[idx] === "}") {
      idx++;
      return obj;
    }
    while (true) {
      skipWs();
      if (idx >= len) {
        throw new ExposureParseError(
          "INVALID_SPEC",
          "Unclosed '{' in YAML flow mapping.",
        );
      }
      let key: string;
      if (text[idx] === '"' || text[idx] === "'") {
        key = parseQuoted();
      } else {
        key = String(parsePlainScalar(true));
      }
      skipWs();
      if (idx >= len || text[idx] !== ":") {
        throw new ExposureParseError(
          "INVALID_SPEC",
          `Expected ':' after key '${key}' in YAML flow mapping.`,
        );
      }
      idx++; // ':'
      const val = parseValue();
      obj[key] = val;
      skipWs();
      if (idx >= len) {
        throw new ExposureParseError(
          "INVALID_SPEC",
          "Unclosed '{' in YAML flow mapping.",
        );
      }
      if (text[idx] === ",") {
        idx++;
        skipWs();
        if (idx < len && text[idx] === "}") {
          idx++;
          return obj;
        }
        continue;
      }
      if (text[idx] === "}") {
        idx++;
        return obj;
      }
      throw new ExposureParseError(
        "INVALID_SPEC",
        "Expected ',' or '}' inside YAML flow mapping.",
      );
    }
  };

  const result = parseValue();
  skipWs();
  if (idx < len) {
    throw new ExposureParseError(
      "INVALID_SPEC",
      `Unexpected trailing characters in YAML flow value at position ${idx}.`,
    );
  }
  return result;
}

function findMappingColonIndex(content: string): number {
  let inSingle = false;
  let inDouble = false;
  for (let i = 0; i < content.length; i++) {
    const ch = content[i];
    if (ch === "'" && !inDouble) {
      if (inSingle && content[i + 1] === "'") {
        i++;
        continue;
      }
      inSingle = !inSingle;
    } else if (ch === '"' && !inSingle) {
      if (content[i - 1] === "\\") {
        let bs = 0;
        let k = i - 1;
        while (k >= 0 && content[k] === "\\") {
          bs++;
          k--;
        }
        if (bs % 2 === 1) continue;
      }
      inDouble = !inDouble;
    } else if (ch === ":" && !inSingle && !inDouble) {
      if (i + 1 === content.length || content[i + 1] === " " || content[i + 1] === "\t") {
        return i;
      }
    }
  }
  return -1;
}

function balanceFlowDelimiters(initial: string): {
  delta: number;
} {
  let inSingle = false;
  let inDouble = false;
  let depth = 0;
  for (let i = 0; i < initial.length; i++) {
    const ch = initial[i];
    if (ch === "'" && !inDouble) {
      if (inSingle && initial[i + 1] === "'") {
        i++;
        continue;
      }
      inSingle = !inSingle;
    } else if (ch === '"' && !inSingle) {
      if (initial[i - 1] === "\\") {
        let bs = 0;
        let k = i - 1;
        while (k >= 0 && initial[k] === "\\") {
          bs++;
          k--;
        }
        if (bs % 2 === 1) continue;
      }
      inDouble = !inDouble;
    } else if (!inSingle && !inDouble) {
      if (ch === "{" || ch === "[") depth++;
      else if (ch === "}" || ch === "]") depth--;
    }
  }
  return { delta: depth };
}

export function parseYaml(rawText: string): unknown {
  const rawLines = rawText.replace(/\r\n/g, "\n").split("\n");
  const lines: YamlLine[] = [];

  for (let i = 0; i < rawLines.length; i++) {
    const raw = rawLines[i];
    const leadingMatch = raw.match(/^[ \t]*/);
    const leading = leadingMatch ? leadingMatch[0] : "";
    if (leading.includes("\t")) {
      throw new ExposureParseError(
        "INVALID_SPEC",
        `YAML line ${i + 1} uses tabs in indentation.`,
      );
    }
    const stripped = stripYamlComment(raw).trimEnd();
    const content = stripped.trimStart();
    if (!content) continue;
    if (content === "---" || content === "...") continue;
    lines.push({
      lineNumber: i + 1,
      indent: leading.length,
      content,
    });
  }

  if (lines.length === 0) {
    throw new ExposureParseError("INVALID_SPEC", "YAML document is empty.");
  }

  let cursor = 0;

  const collectFlowText = (firstChunk: string, baseLine: number): string => {
    let combined = firstChunk;
    let depth = balanceFlowDelimiters(firstChunk).delta;
    while (depth > 0) {
      if (cursor >= lines.length) {
        throw new ExposureParseError(
          "INVALID_SPEC",
          `Unclosed flow collection starting on YAML line ${baseLine}.`,
        );
      }
      const next = lines[cursor++];
      combined += " " + next.content;
      depth += balanceFlowDelimiters(next.content).delta;
    }
    if (depth < 0) {
      throw new ExposureParseError(
        "INVALID_SPEC",
        `Unexpected closing bracket near YAML line ${baseLine}.`,
      );
    }
    return combined;
  };

  const collectBlockScalar = (parentIndent: number, folded: boolean): string => {
    const collected: Array<{ indent: number; text: string }> = [];
    let minIndent = -1;
    while (cursor < lines.length) {
      const next = lines[cursor];
      if (next.indent <= parentIndent) break;
      if (minIndent === -1 || next.indent < minIndent) {
        minIndent = next.indent;
      }
      collected.push({ indent: next.indent, text: next.content });
      cursor++;
    }
    if (collected.length === 0) return "";
    const normalized = collected.map(
      (c) => " ".repeat(c.indent - minIndent) + c.text,
    );
    return folded ? normalized.join(" ") : normalized.join("\n");
  };

  const parseInlineValue = (
    rawValue: string,
    ownerIndent: number,
    lineNumber: number,
  ): unknown => {
    const val = rawValue.trim();
    if (val === "|" || val === "|-" || val === "|+") {
      return collectBlockScalar(ownerIndent, false);
    }
    if (val === ">" || val === ">-" || val === ">+") {
      return collectBlockScalar(ownerIndent, true);
    }
    if (val.startsWith("{") || val.startsWith("[")) {
      const flowText = collectFlowText(val, lineNumber);
      return parseFlowYaml(flowText);
    }
    if (val === "") {
      if (cursor < lines.length && lines[cursor].indent > ownerIndent) {
        return parseNode(lines[cursor].indent);
      }
      if (
        cursor < lines.length &&
        lines[cursor].indent === ownerIndent &&
        (lines[cursor].content === "-" || lines[cursor].content.startsWith("- "))
      ) {
        return parseSequence(ownerIndent);
      }
      return null;
    }
    return parseYamlScalar(val);
  };

  const parseSequence = (seqIndent: number): unknown[] => {
    const items: unknown[] = [];
    while (cursor < lines.length) {
      const line = lines[cursor];
      if (line.indent < seqIndent) break;
      if (line.indent > seqIndent) {
        throw new ExposureParseError(
          "INVALID_SPEC",
          `Unexpected indentation on YAML line ${line.lineNumber}.`,
        );
      }
      if (line.content !== "-" && !line.content.startsWith("- ")) break;
      cursor++;

      if (line.content === "-") {
        if (cursor < lines.length && lines[cursor].indent > seqIndent) {
          items.push(parseNode(lines[cursor].indent));
        } else {
          items.push(null);
        }
        continue;
      }

      const rest = line.content.slice(2).trimStart();
      if (rest.startsWith("{") || rest.startsWith("[")) {
        const flowText = collectFlowText(rest, line.lineNumber);
        items.push(parseFlowYaml(flowText));
        continue;
      }

      const colonIdx = findMappingColonIndex(rest);
      if (colonIdx !== -1) {
        const entryIndent =
          seqIndent + (line.content.length - rest.length);
        const keyRaw = rest.slice(0, colonIdx).trim();
        const key = String(parseYamlScalar(keyRaw));
        const valPart = rest.slice(colonIdx + 1).trim();
        const obj: Record<string, unknown> = {};
        obj[key] = parseInlineValue(valPart, entryIndent, line.lineNumber);

        while (cursor < lines.length && lines[cursor].indent === entryIndent) {
          const sibling = lines[cursor];
          const sibColon = findMappingColonIndex(sibling.content);
          if (sibColon === -1) {
            throw new ExposureParseError(
              "INVALID_SPEC",
              `Expected key-value mapping on YAML line ${sibling.lineNumber}.`,
            );
          }
          cursor++;
          const sKey = String(
            parseYamlScalar(sibling.content.slice(0, sibColon).trim()),
          );
          const sVal = sibling.content.slice(sibColon + 1).trim();
          obj[sKey] = parseInlineValue(sVal, entryIndent, sibling.lineNumber);
        }
        items.push(obj);
      } else {
        items.push(parseInlineValue(rest, seqIndent, line.lineNumber));
      }
    }
    return items;
  };

  const parseMapping = (mapIndent: number): Record<string, unknown> => {
    const obj: Record<string, unknown> = {};
    while (cursor < lines.length) {
      const line = lines[cursor];
      if (line.indent < mapIndent) break;
      if (line.indent > mapIndent) {
        throw new ExposureParseError(
          "INVALID_SPEC",
          `Unexpected indentation on YAML line ${line.lineNumber}.`,
        );
      }
      if (line.content === "-" || line.content.startsWith("- ")) break;

      const colonIdx = findMappingColonIndex(line.content);
      if (colonIdx === -1) {
        throw new ExposureParseError(
          "INVALID_SPEC",
          `Expected ':' mapping separator on YAML line ${line.lineNumber}.`,
        );
      }
      cursor++;
      const keyRaw = line.content.slice(0, colonIdx).trim();
      if (!keyRaw) {
        throw new ExposureParseError(
          "INVALID_SPEC",
          `Missing mapping key on YAML line ${line.lineNumber}.`,
        );
      }
      const key = String(parseYamlScalar(keyRaw));
      const valRaw = line.content.slice(colonIdx + 1).trim();
      obj[key] = parseInlineValue(valRaw, mapIndent, line.lineNumber);
    }
    return obj;
  };

  const parseNode = (expectedIndent: number): unknown => {
    if (cursor >= lines.length) return null;
    const line = lines[cursor];
    if (line.content === "-" || line.content.startsWith("- ")) {
      return parseSequence(expectedIndent);
    }
    if (line.content.startsWith("{") || line.content.startsWith("[")) {
      cursor++;
      const flowText = collectFlowText(line.content, line.lineNumber);
      return parseFlowYaml(flowText);
    }
    const colonIdx = findMappingColonIndex(line.content);
    if (colonIdx !== -1) {
      return parseMapping(expectedIndent);
    }
    cursor++;
    return parseYamlScalar(line.content);
  };

  const root = parseNode(lines[0].indent);
  if (cursor < lines.length) {
    throw new ExposureParseError(
      "INVALID_SPEC",
      `Unexpected indentation or content on YAML line ${lines[cursor].lineNumber}.`,
    );
  }
  return root;
}

export function parseOpenApiSpec(specText: string): Record<string, unknown> {
  const byteLen = Buffer.byteLength(specText, "utf8");
  if (byteLen > MAX_SCAN_TEXT_BYTES) {
    throw new ExposureParseError(
      "INPUT_TOO_LARGE",
      "OpenAPI input exceeds the 256 KB limit.",
    );
  }

  const trimmed = specText.trim();
  let parsed: unknown;
  if (trimmed.startsWith("{") || trimmed.startsWith("[")) {
    try {
      parsed = JSON.parse(trimmed);
    } catch (err) {
      throw new ExposureParseError(
        "INVALID_SPEC",
        `Invalid OpenAPI JSON: ${err instanceof Error ? err.message : "parse error"}`,
      );
    }
  } else {
    parsed = parseYaml(specText);
  }

  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    throw new ExposureParseError(
      "INVALID_SPEC",
      "OpenAPI or Swagger specification must parse to an object.",
    );
  }

  const doc = parsed as Record<string, unknown>;
  if (!("openapi" in doc) && !("swagger" in doc) && !("paths" in doc)) {
    throw new ExposureParseError(
      "INVALID_SPEC",
      "Specification must include openapi, swagger, or paths.",
    );
  }
  return doc;
}

function resolveJsonPointer(
  root: Record<string, unknown>,
  ref: string,
): unknown {
  if (!ref.startsWith("#/")) return undefined;
  const segments = ref
    .slice(2)
    .split("/")
    .map((s) => s.replace(/~1/g, "/").replace(/~0/g, "~"));
  let current: unknown = root;
  for (const seg of segments) {
    if (!current || typeof current !== "object" || Array.isArray(current)) {
      return undefined;
    }
    current = (current as Record<string, unknown>)[seg];
  }
  return current;
}

function isPlainObject(val: unknown): val is Record<string, unknown> {
  return Boolean(val && typeof val === "object" && !Array.isArray(val));
}

const HTTP_METHODS = new Set([
  "get",
  "post",
  "put",
  "patch",
  "delete",
  "options",
  "head",
  "trace",
]);

function categoryRecommendation(category: SensitiveCategory): string {
  switch (category) {
    case "auth":
      return "Add TLS + Nen payload encryption so credentials stay ciphertext past TLS termination.";
    case "pci":
      return "Add TLS + Nen payload encryption so payment fields never hit CDN or proxy logs in plaintext.";
    case "pii_phi":
      return "Add TLS + Nen payload encryption to keep regulated PII and PHI ciphertext across intermediaries.";
    case "ai_prompt":
      return "Use @withnen/ai on top of TLS to keep prompts ciphertext across your own stack and intermediaries.";
  }
}

function analyzeOpenApiDocument(doc: Record<string, unknown>): {
  findings: ExposureFinding[];
  operationsChecked: number;
} {
  const findings: ExposureFinding[] = [];
  const seenKeys = new Set<string>();
  let operationsChecked = 0;

  const recordFinding = (
    location: string,
    fieldPath: string,
    fieldName: string,
    category: SensitiveCategory,
  ) => {
    const dedupeKey = `${location}|${fieldPath}|${category}`;
    if (seenKeys.has(dedupeKey)) return;
    seenKeys.add(dedupeKey);
    findings.push({
      id: `oa-${findings.length + 1}`,
      source: "openapi",
      category,
      location,
      field: fieldPath,
      sample: "(schema field)",
      severity: category === "pci" || category === "auth" ? "critical" : "high",
      recommendation: categoryRecommendation(category),
    });
  };

  const walkSchema = (
    node: unknown,
    location: string,
    prefix: string,
    activeRefs: Set<string>,
    depth: number,
  ) => {
    if (!isPlainObject(node) || depth > 32) return;

    if (typeof node.$ref === "string") {
      const ref = node.$ref;
      if (activeRefs.has(ref)) return;
      const target = resolveJsonPointer(doc, ref);
      if (target !== undefined) {
        activeRefs.add(ref);
        walkSchema(target, location, prefix, activeRefs, depth + 1);
        activeRefs.delete(ref);
      }
      return;
    }

    for (const combinator of ["allOf", "oneOf", "anyOf"] as const) {
      const list = node[combinator];
      if (Array.isArray(list)) {
        for (const sub of list) {
          walkSchema(sub, location, prefix, activeRefs, depth + 1);
        }
      }
    }

    if (isPlainObject(node.properties)) {
      for (const [propName, propSchema] of Object.entries(node.properties)) {
        const nextPath = prefix ? `${prefix}.${propName}` : propName;
        const category = classifySensitiveField(propName);
        if (category) {
          recordFinding(location, nextPath, propName, category);
        }
        walkSchema(propSchema, location, nextPath, activeRefs, depth + 1);
      }
    }

    if (node.items !== undefined) {
      walkSchema(
        node.items,
        location,
        prefix ? `${prefix}[]` : "[]",
        activeRefs,
        depth + 1,
      );
    }

    if (isPlainObject(node.additionalProperties)) {
      walkSchema(
        node.additionalProperties,
        location,
        prefix ? `${prefix}.*` : "*",
        activeRefs,
        depth + 1,
      );
    }
  };

  const inspectParameter = (
    rawParam: unknown,
    location: string,
    activeRefs: Set<string>,
  ) => {
    let param = rawParam;
    if (isPlainObject(param) && typeof param.$ref === "string") {
      if (activeRefs.has(param.$ref)) return;
      const resolved = resolveJsonPointer(doc, param.$ref);
      if (!isPlainObject(resolved)) return;
      param = resolved;
    }
    if (!isPlainObject(param)) return;

    const paramName = typeof param.name === "string" ? param.name : "";
    const paramIn = typeof param.in === "string" ? param.in : "param";
    if (paramName) {
      const cat = classifySensitiveField(paramName);
      if (cat) {
        recordFinding(location, `${paramIn}.${paramName}`, paramName, cat);
      }
    }
    if (param.schema !== undefined) {
      walkSchema(
        param.schema,
        location,
        paramName && paramIn !== "body" ? `${paramIn}.${paramName}` : "",
        activeRefs,
        0,
      );
    }
  };

  const pathsObj = doc.paths;
  if (!isPlainObject(pathsObj)) {
    return { findings, operationsChecked };
  }

  for (const [routePath, pathItem] of Object.entries(pathsObj)) {
    if (!isPlainObject(pathItem)) continue;
    const sharedParams = Array.isArray(pathItem.parameters)
      ? pathItem.parameters
      : [];

    for (const [methodKey, opVal] of Object.entries(pathItem)) {
      if (!HTTP_METHODS.has(methodKey.toLowerCase())) continue;
      if (!isPlainObject(opVal)) continue;

      operationsChecked++;
      const location = `${methodKey.toUpperCase()} ${routePath}`;

      const opParams = Array.isArray(opVal.parameters) ? opVal.parameters : [];
      for (const param of [...sharedParams, ...opParams]) {
        inspectParameter(param, location, new Set());
      }

      // OpenAPI 3.x requestBody
      let reqBody: unknown = opVal.requestBody;
      if (isPlainObject(reqBody) && typeof reqBody.$ref === "string") {
        reqBody = resolveJsonPointer(doc, reqBody.$ref);
      }
      if (isPlainObject(reqBody) && isPlainObject(reqBody.content)) {
        for (const media of Object.values(reqBody.content)) {
          if (isPlainObject(media) && media.schema !== undefined) {
            walkSchema(media.schema, location, "", new Set(), 0);
          }
        }
      }

      // OpenAPI 3.x & Swagger 2.0 responses
      if (isPlainObject(opVal.responses)) {
        for (const [statusCode, rawResp] of Object.entries(opVal.responses)) {
          let resp = rawResp;
          if (isPlainObject(resp) && typeof resp.$ref === "string") {
            resp = resolveJsonPointer(doc, resp.$ref);
          }
          if (!isPlainObject(resp)) continue;
          const respPrefix = `response.${statusCode}`;
          if (resp.schema !== undefined) {
            walkSchema(resp.schema, location, respPrefix, new Set(), 0);
          }
          if (isPlainObject(resp.content)) {
            for (const media of Object.values(resp.content)) {
              if (isPlainObject(media) && media.schema !== undefined) {
                walkSchema(media.schema, location, respPrefix, new Set(), 0);
              }
            }
          }
        }
      }
    }
  }

  return { findings, operationsChecked };
}

function analyzeLogLines(logText: string): {
  findings: ExposureFinding[];
  linesChecked: number;
} {
  const byteLen = Buffer.byteLength(logText, "utf8");
  if (byteLen > MAX_SCAN_TEXT_BYTES) {
    throw new ExposureParseError(
      "INPUT_TOO_LARGE",
      "Log input exceeds the 256 KB limit.",
    );
  }

  const lines = logText.replace(/\r\n/g, "\n").split("\n");
  const findings: ExposureFinding[] = [];
  let linesChecked = 0;

  const pushLogFinding = (
    lineNum: number,
    category: SensitiveCategory,
    field: string,
    rawVal: string,
    routeContext: string,
  ) => {
    findings.push({
      id: `log-${findings.length + 1}`,
      source: "log",
      category,
      location: routeContext ? `line ${lineNum} (${routeContext})` : `line ${lineNum}`,
      field,
      sample: redactValue(rawVal),
      severity: category === "pci" || category === "auth" ? "critical" : "high",
      recommendation: categoryRecommendation(category),
    });
  };

  const inspectJsonObject = (
    obj: unknown,
    lineNum: number,
    routeContext: string,
    prefix: string,
    depth: number,
  ) => {
    if (!isPlainObject(obj) || depth > 8) return;
    for (const [k, v] of Object.entries(obj)) {
      const path = prefix ? `${prefix}.${k}` : k;
      const cat = classifySensitiveField(k);
      if (cat && v !== null && v !== undefined && typeof v !== "object") {
        pushLogFinding(lineNum, cat, path, String(v), routeContext);
      } else if (isPlainObject(v)) {
        inspectJsonObject(v, lineNum, routeContext, path, depth + 1);
      } else if (Array.isArray(v)) {
        if (cat && v.length > 0) {
          pushLogFinding(lineNum, cat, path, JSON.stringify(v[0]), routeContext);
        } else {
          for (const item of v.slice(0, 5)) {
            if (isPlainObject(item)) {
              inspectJsonObject(item, lineNum, routeContext, path, depth + 1);
            }
          }
        }
      }
    }
  };

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trim();
    if (!line) continue;
    linesChecked++;
    const lineNum = i + 1;

    const httpMatch = line.match(
      /\b(GET|POST|PUT|PATCH|DELETE|HEAD|OPTIONS)\s+(\/[^\s"?]+)/i,
    );
    const routeContext = httpMatch
      ? `${httpMatch[1].toUpperCase()} ${httpMatch[2]}`
      : "";

    if (line.startsWith("{") && line.endsWith("}")) {
      try {
        const parsed = JSON.parse(line);
        if (isPlainObject(parsed)) {
          const jsonRoute =
            typeof parsed.path === "string"
              ? `${typeof parsed.method === "string" ? parsed.method.toUpperCase() : "HTTP"} ${parsed.path}`
              : routeContext;
          inspectJsonObject(parsed, lineNum, jsonRoute, "", 0);
          continue;
        }
      } catch {
        // Fall through to structured key-value / pattern scanning
      }
    }

    const foundOnLine = new Set<string>();

    // Key-value pairs: key=val, key="val", key: val
    const kvRegex =
      /\b([a-zA-Z_][a-zA-Z0-9_.-]{1,40})\s*(?:=|:)\s*("[^"]*"|'[^']*'|[^\s,;]+)/g;
    let kvMatch: RegExpExecArray | null;
    while ((kvMatch = kvRegex.exec(line)) !== null) {
      const key = kvMatch[1];
      const val = kvMatch[2];
      const cat = classifySensitiveField(key);
      if (cat) {
        const dedupe = `${key.toLowerCase()}|${cat}`;
        if (!foundOnLine.has(dedupe)) {
          foundOnLine.add(dedupe);
          pushLogFinding(lineNum, cat, key, val, routeContext);
        }
      }
    }

    // Bearer JWT / secret tokens
    const bearerMatch = line.match(/\bBearer\s+([A-Za-z0-9\-._~+/]+=*)/i);
    if (bearerMatch && !foundOnLine.has("authorization|auth")) {
      foundOnLine.add("authorization|auth");
      pushLogFinding(lineNum, "auth", "authorization", bearerMatch[1], routeContext);
    }

    // API secret tokens (sk-..., sk_live_..., sk_test_...)
    const apiKeyMatch = line.match(/\b(sk[-_](?:live|test|proj)[-_A-Za-z0-9]{8,}|sk-[A-Za-z0-9]{16,})\b/);
    if (apiKeyMatch && !foundOnLine.has("api_key|auth")) {
      foundOnLine.add("api_key|auth");
      pushLogFinding(lineNum, "auth", "api_key", apiKeyMatch[1], routeContext);
    }

    // SSN pattern
    const ssnMatch = line.match(/\b(\d{3}-\d{2}-\d{4})\b/);
    if (ssnMatch && !foundOnLine.has("ssn|pii_phi")) {
      foundOnLine.add("ssn|pii_phi");
      pushLogFinding(lineNum, "pii_phi", "ssn", ssnMatch[1], routeContext);
    }

    // Email address outside key-value
    const emailMatch = line.match(/\b([a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,})\b/);
    if (emailMatch && !foundOnLine.has("email|pii_phi")) {
      foundOnLine.add("email|pii_phi");
      pushLogFinding(lineNum, "pii_phi", "email", emailMatch[1], routeContext);
    }
  }

  return { findings, linesChecked };
}

export interface AnalyzeExposuresInput {
  specText?: string | null;
  logText?: string | null;
  tlsProbe?: TlsProbeResult | null;
}

export function analyzeExposures(input: AnalyzeExposuresInput): ScanResult {
  const specText = typeof input.specText === "string" ? input.specText.trim() : "";
  const logText = typeof input.logText === "string" ? input.logText.trim() : "";
  const tlsProbe = input.tlsProbe ?? null;

  if (!tlsProbe && !specText && !logText) {
    throw new ExposureParseError(
      "MISSING_INPUT",
      "Provide a target HTTPS URL, an OpenAPI specification, or log text.",
    );
  }

  let openApiFindings: ExposureFinding[] = [];
  let openapiOperationsChecked = 0;
  if (specText) {
    const doc = parseOpenApiSpec(input.specText!);
    const analyzed = analyzeOpenApiDocument(doc);
    openApiFindings = analyzed.findings;
    openapiOperationsChecked = analyzed.operationsChecked;
  }

  let logFindings: ExposureFinding[] = [];
  let logLinesChecked = 0;
  if (logText) {
    const analyzed = analyzeLogLines(input.logText!);
    logFindings = analyzed.findings;
    logLinesChecked = analyzed.linesChecked;
  }

  const exposures = [...openApiFindings, ...logFindings].slice(0, 200);
  const uniqueCategories = Array.from(
    new Set(exposures.map((item) => item.category)),
  );
  const exposedOpenApiRoutes = new Set(
    openApiFindings.map((item) => item.location),
  ).size;
  const exposedLogFindings = logFindings.length;

  const breakdown: ScoreBreakdownItem[] = [];
  let score = 100;

  if (tlsProbe) {
    const protocol =
      tlsProbe.tls.protocol ?? tlsProbe.pqProbe.negotiatedVersion;
    if (protocol !== "TLSv1.3") {
      score -= 35;
      breakdown.push({
        code: "TLS_BELOW_1_3",
        label: `Negotiated ${protocol ?? "legacy TLS"} instead of TLS 1.3`,
        delta: -35,
      });
    } else if (!tlsProbe.pqProbe.hybridPqSupported) {
      score -= 25;
      breakdown.push({
        code: "NO_HYBRID_PQ",
        label: "TLS 1.3 lacks hybrid post-quantum key exchange",
        delta: -25,
      });
    } else if (tlsProbe.pqProbe.pqDraft) {
      score -= 10;
      breakdown.push({
        code: "DRAFT_HYBRID_PQ",
        label: "TLS 1.3 uses draft group 0x6399 instead of FIPS 203 0x11ec",
        delta: -10,
      });
    }

    if (!tlsProbe.tls.authorized) {
      score -= 15;
      breakdown.push({
        code: "INVALID_CERT",
        label: "TLS certificate failed trust validation",
        delta: -15,
      });
    }

    if (!tlsProbe.http.nenEndpointDetected) {
      score -= 20;
      breakdown.push({
        code: "NO_NEN_ENDPOINT",
        label: "Target lacks application-layer Nen endpoint headers",
        delta: -20,
      });
    }
  }

  if (uniqueCategories.length > 0) {
    const categoryDeduction = Math.min(32, uniqueCategories.length * 8);
    score -= categoryDeduction;
    breakdown.push({
      code: "EXPOSED_CATEGORIES",
      label: `Plaintext exposure across ${uniqueCategories.length} sensitive categories`,
      delta: -categoryDeduction,
    });
  }

  const routeAndLogCount = exposedOpenApiRoutes + exposedLogFindings;
  if (routeAndLogCount > 0) {
    const findingDeduction = Math.min(20, routeAndLogCount * 2);
    score -= findingDeduction;
    breakdown.push({
      code: "EXPOSED_FINDINGS",
      label: `${exposedOpenApiRoutes} exposed routes and ${exposedLogFindings} log findings`,
      delta: -findingDeduction,
    });
  }

  const readinessScore = Math.max(0, Math.min(100, score));

  return {
    targetUrl: tlsProbe?.targetUrl ?? null,
    tlsProbe,
    readinessScore,
    scoreBreakdown: breakdown,
    exposures,
    summary: {
      totalExposures: exposures.length,
      exposedCategories: uniqueCategories,
      exposedOpenApiRoutes,
      exposedLogFindings,
      openapiOperationsChecked,
      logLinesChecked,
    },
    scannedAt: new Date().toISOString(),
  };
}
