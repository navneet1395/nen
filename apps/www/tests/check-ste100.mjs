import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath, pathToFileURL } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const WWW_DIR = path.resolve(__dirname, "..");
const REPO_ROOT = path.resolve(WWW_DIR, "../..");
const wwwRequire = createRequire(path.join(WWW_DIR, "package.json"));
const ts = wwwRequire("typescript");

export const BANNED_HYPE_RE =
  /\b(?:seamless|seamlessly|revolutionary|blazing|blazingly|drop-dead|super|effortless|effortlessly|game-changing|cutting-edge|next-gen|magic|magically|unbreakable|bulletproof|turnkey|plug-and-play|best-in-class|world-class|enterprise-grade|ultra-fast)\b/gi;

const NON_PARTICIPLE_EN_ED = new Set([
  "open",
  "often",
  "even",
  "between",
  "then",
  "when",
  "seven",
  "ten",
  "eleven",
  "fifteen",
  "sixteen",
  "seventeen",
  "eighteen",
  "nineteen",
  "hundred",
  "red",
  "bed",
  "led",
  "need",
  "speed",
  "feed",
  "seed",
  "green",
  "screen",
  "teen",
  "keen",
  "queen",
  "kitchen",
  "chicken",
  "listen",
  "happen",
  "often",
  "sudden",
  "wooden",
  "golden",
  "token",
  "children",
  "women",
  "men",
]);

export const PASSIVE_RE =
  /\b(?:is|are|was|were|been|being)\s+(?:(?:not|never|always|also|now|already)\s+)?([a-z]+(?:ed|en)|built|sent|made|kept|held|set|run|put|cut|read|written|driven|shown|known|seen|given|taken|found|told|sold|paid|chosen|bound|drawn|grown|thrown)\b/gi;

export const TARGET_REPO_FILES = [
  "apps/www/public/llms.txt",
  "apps/www/src/app/docs/gateway/page.mdx",
  "apps/www/src/app/docs/python/page.mdx",
  "apps/www/src/app/pricing/page.tsx",
  "apps/www/src/components/pricing-checkout.tsx",
  "apps/www/src/app/pricing/success/page.tsx",
  "apps/www/src/app/pqc-migration/page.tsx",
  "apps/www/src/components/assessment-form.tsx",
  "apps/www/src/app/scan/page.tsx",
  "apps/www/src/components/scan-workbench.tsx",
  "apps/www/src/app/solutions/hipaa-healthtech/page.tsx",
  "apps/www/src/app/solutions/pci-fintech/page.tsx",
  "apps/www/src/app/solutions/private-ai/page.tsx",
  ".github/actions/withnen-scan/README.md",
  "integrations/aws-marketplace/README.md",
  "integrations/gcp-marketplace/README.md",
  "integrations/vanta-drata/README.md",
];

const DEFAULT_TEAMWORK_SPEC =
  "/Users/navneetgupta/.gemini/antigravity/scratch/teamwork/9f13cede-1b2d-420f-be91-ba1c6f383cb3/.agents/teamwork/orchestrator_1/SPEC.md";

function maskDotsForSentenceSplit(text) {
  return text
    .replace(/https?:\/\/\S+/g, "URL_TOKEN")
    .replace(/\b(?:e\.g\.|i\.e\.|etc\.|vs\.|U\.S\.|Node\.js|Next\.js|React\.js)\b/gi, (m) =>
      m.replace(/\./g, "_DOT_"),
    )
    .replace(/\b([A-Za-z0-9_-]+)\.([a-z0-9]{1,5})\b/g, "$1_DOT_$2")
    .replace(/(\d)\.(\d)/g, "$1_DOT_$2");
}

function cleanMarkdownLine(line) {
  return line
    .replace(/[*_~]+/g, "")
    .replace(/`[^`]*`/g, "CODE_TOKEN")
    .replace(/!\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
    .replace(/^\s{0,3}#{1,6}\s+/, "")
    .replace(/^\s*>\s?/, "")
    .replace(/^\s*(?:[-*+]|\d+\.)\s+/, "")
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function extractMarkdownProseUnits(content, isMdx = false) {
  const lines = content.split(/\r?\n/);
  const units = [];
  let inFence = false;
  let fenceChar = "";
  let inHtmlComment = false;
  let paragraphLines = [];
  let paragraphStartLine = 1;

  const flushParagraph = () => {
    if (paragraphLines.length === 0) return;
    const joined = paragraphLines.join(" ").replace(/\s+/g, " ").trim();
    if (joined) {
      units.push({ line: paragraphStartLine, text: joined });
    }
    paragraphLines = [];
  };

  let inMdxEsm = false;
  let mdxBraceDepth = 0;

  for (let idx = 0; idx < lines.length; idx++) {
    const lineNum = idx + 1;
    const raw = lines[idx];
    const trimmed = raw.trim();

    if (inMdxEsm) {
      for (const ch of trimmed) {
        if (ch === "{") mdxBraceDepth++;
        else if (ch === "}") mdxBraceDepth--;
      }
      const strMatch = trimmed.match(/^(?:title|description)\s*:\s*"([^"]+)"/);
      if (strMatch) {
        units.push({ line: lineNum, text: strMatch[1].trim() });
      }
      if (mdxBraceDepth <= 0 || trimmed.endsWith(";")) {
        inMdxEsm = false;
        mdxBraceDepth = 0;
      }
      continue;
    }

    if (inFence) {
      if (trimmed.startsWith(fenceChar.repeat(3))) {
        inFence = false;
      }
      continue;
    }

    const fenceMatch = trimmed.match(/^(`{3,}|~{3,})/);
    if (fenceMatch) {
      flushParagraph();
      inFence = true;
      fenceChar = fenceMatch[1][0];
      continue;
    }

    if (inHtmlComment) {
      if (trimmed.includes("-->")) {
        inHtmlComment = false;
      }
      continue;
    }
    if (trimmed.startsWith("<!--")) {
      flushParagraph();
      if (!trimmed.includes("-->")) {
        inHtmlComment = true;
      }
      continue;
    }

    if (
      !trimmed ||
      /^[-*_]{3,}$/.test(trimmed) ||
      /^\|[\s:|-]+\|$/.test(trimmed)
    ) {
      flushParagraph();
      continue;
    }

    if (isMdx && (/^import\s+/.test(trimmed) || /^export\s+/.test(trimmed))) {
      flushParagraph();
      let depth = 0;
      for (const ch of trimmed) {
        if (ch === "{") depth++;
        else if (ch === "}") depth--;
      }
      if (depth > 0 && !trimmed.endsWith(";")) {
        inMdxEsm = true;
        mdxBraceDepth = depth;
      }
      continue;
    }

    if (trimmed.startsWith("|")) {
      flushParagraph();
      const cells = trimmed
        .split("|")
        .slice(1, -1)
        .map((c) => cleanMarkdownLine(c))
        .filter(Boolean);
      for (const cell of cells) {
        units.push({ line: lineNum, text: cell });
      }
      continue;
    }

    const isHeading = /^#{1,6}\s+/.test(trimmed);
    const isList = /^(?:[-*+]|\d+\.)\s+/.test(trimmed);
    const isQuote = trimmed.startsWith(">");
    const cleaned = cleanMarkdownLine(raw);
    if (!cleaned) {
      flushParagraph();
      continue;
    }

    if (isHeading || isList || isQuote) {
      flushParagraph();
      units.push({ line: lineNum, text: cleaned });
      continue;
    }

    if (paragraphLines.length === 0) {
      paragraphStartLine = lineNum;
    }
    paragraphLines.push(cleaned);
  }
  flushParagraph();
  return units;
}

const JSX_PROSE_ATTRS = new Set([
  "title",
  "alt",
  "placeholder",
  "aria-label",
  "label",
  "description",
  "subtitle",
  "heading",
  "summary",
]);

const OBJ_PROSE_KEYS = new Set([
  "title",
  "description",
  "headline",
  "text",
  "answer",
  "question",
  "summary",
  "label",
  "note",
  "error",
  "subtitle",
  "heading",
]);

function looksLikeCodeOrCss(str) {
  const s = str.trim();
  if (!s) return true;
  if (/^https?:\/\//i.test(s) || /^\/[a-z0-9/_-]*$/i.test(s)) return true;
  if (/^(?:npm|npx|pip|curl|git|docker|node)\s+/.test(s)) return true;
  if (/^[a-z0-9-:/.[\]()]+(?:\s+[a-z0-9-:/.[\]()]+){2,}$/.test(s) && /-/.test(s) && !/[.!?]$/.test(s)) {
    // Tailwind class strings
    return true;
  }
  if (!/[a-zA-Z]{2,}/.test(s)) return true;
  return false;
}

export function extractTsxProseUnits(content, filePath) {
  const sf = ts.createSourceFile(filePath, content, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  const units = [];

  const record = (node, rawText) => {
    const cleaned = rawText.replace(/\s+/g, " ").trim();
    if (!cleaned || looksLikeCodeOrCss(cleaned)) return;
    const { line } = sf.getLineAndCharacterOfPosition(node.getStart(sf));
    units.push({ line: line + 1, text: cleaned });
  };

  function visit(node) {
    if (ts.isJsxElement(node)) {
      const tagName = node.openingElement.tagName.getText(sf);
      if (
        tagName === "script" ||
        tagName === "style" ||
        tagName === "pre" ||
        tagName === "code" ||
        tagName === "CodeBlock" ||
        tagName.endsWith("Code")
      ) {
        // Check opening attributes only, skip raw code children
        for (const attr of node.openingElement.attributes.properties) {
          visit(attr);
        }
        return;
      }
      // Combine adjacent JsxText and inline string/code expressions inside a single JSX element paragraph
      let buf = "";
      let firstNode = null;
      const flush = () => {
        if (firstNode && buf.trim()) {
          record(firstNode, buf);
        }
        buf = "";
        firstNode = null;
      };
      for (const child of node.children) {
        if (ts.isJsxText(child)) {
          const text = child.getText(sf).replace(/\s+/g, " ");
          if (text.trim()) {
            if (!firstNode) firstNode = child;
            buf += text;
          }
        } else if (ts.isJsxExpression(child) && child.expression) {
          if (ts.isStringLiteral(child.expression) || ts.isNoSubstitutionTemplateLiteral(child.expression)) {
            if (!firstNode) firstNode = child;
            buf += ` ${child.expression.text} `;
          } else {
            flush();
            visit(child.expression);
          }
        } else if (ts.isJsxElement(child) || ts.isJsxSelfClosingElement(child)) {
          const childTag = ts.isJsxElement(child)
            ? child.openingElement.tagName.getText(sf)
            : child.tagName.getText(sf);
          if (childTag === "code") {
            if (!firstNode) firstNode = child;
            buf += " CODE_TOKEN ";
          } else if (childTag === "strong" || childTag === "em" || childTag === "span" || childTag === "a") {
            // Inline phrasing element: extract its text cleanly as separate visit or inline
            flush();
            visit(child);
          } else {
            flush();
            visit(child);
          }
        } else {
          flush();
          visit(child);
        }
      }
      flush();
      visit(node.openingElement);
      return;
    }

    if (ts.isJsxAttribute(node)) {
      const attrName = node.name.getText(sf);
      if (JSX_PROSE_ATTRS.has(attrName) && node.initializer && ts.isStringLiteral(node.initializer)) {
        record(node.initializer, node.initializer.text);
      }
      if (node.initializer && ts.isJsxExpression(node.initializer)) {
        visit(node.initializer);
      }
      return;
    }

    if (ts.isPropertyAssignment(node)) {
      const keyName = ts.isIdentifier(node.name) || ts.isStringLiteral(node.name) ? node.name.text : "";
      if (
        OBJ_PROSE_KEYS.has(keyName) &&
        (ts.isStringLiteral(node.initializer) || ts.isNoSubstitutionTemplateLiteral(node.initializer))
      ) {
        record(node.initializer, node.initializer.text);
        return;
      }
    }

    ts.forEachChild(node, visit);
  }

  visit(sf);
  return units;
}

export function checkProseText(fileLabel, units) {
  const violations = [];

  for (const unit of units) {
    // 1. Banned hype words
    BANNED_HYPE_RE.lastIndex = 0;
    let m;
    while ((m = BANNED_HYPE_RE.exec(unit.text)) !== null) {
      violations.push({
        file: fileLabel,
        line: unit.line,
        rule: "hype-word",
        detail: `Banned hype word "${m[0]}" in: ${unit.text}`,
      });
    }

    // 2. Passive constructions
    PASSIVE_RE.lastIndex = 0;
    while ((m = PASSIVE_RE.exec(unit.text)) !== null) {
      const participle = m[1].toLowerCase();
      if (NON_PARTICIPLE_EN_ED.has(participle)) continue;
      violations.push({
        file: fileLabel,
        line: unit.line,
        rule: "passive-voice",
        detail: `Passive construction "${m[0]}" in: ${unit.text}`,
      });
    }

    // 3. Sentence length > 25 words
    const masked = maskDotsForSentenceSplit(unit.text);
    const sentences = masked.split(/[.!?]+(?:\s+|$)/);
    for (const rawSent of sentences) {
      const sent = rawSent.trim();
      if (!sent) continue;
      const words = sent.split(/\s+/).filter(Boolean);
      if (words.length > 25) {
        violations.push({
          file: fileLabel,
          line: unit.line,
          rule: "sentence-length",
          detail: `Sentence has ${words.length} words (> 25): ${sent.replace(/_DOT_/g, ".")}`,
        });
      }
    }
  }

  return violations;
}

export function checkFileSte100(absPath, label = absPath) {
  const content = fs.readFileSync(absPath, "utf8");
  const ext = path.extname(absPath).toLowerCase();
  let units = [];
  if (ext === ".tsx" || ext === ".ts") {
    units = extractTsxProseUnits(content, absPath);
  } else {
    units = extractMarkdownProseUnits(content, ext === ".mdx");
  }
  return checkProseText(label, units);
}

export function runSte100Check({
  allowMissing = false,
  specPath = process.env.SPEC_MD_PATH ||
    (fs.existsSync(path.join(REPO_ROOT, "SPEC.md"))
      ? path.join(REPO_ROOT, "SPEC.md")
      : fs.existsSync(DEFAULT_TEAMWORK_SPEC)
        ? DEFAULT_TEAMWORK_SPEC
        : null),
} = {}) {
  const allViolations = [];
  const missingFiles = [];
  const checkedFiles = [];

  for (const rel of TARGET_REPO_FILES) {
    const abs = path.join(REPO_ROOT, rel);
    if (!fs.existsSync(abs)) {
      missingFiles.push(rel);
      if (!allowMissing) {
        allViolations.push({
          file: rel,
          line: 1,
          rule: "missing-file",
          detail: `Target file does not exist: ${rel}`,
        });
      }
      continue;
    }
    checkedFiles.push(rel);
    allViolations.push(...checkFileSte100(abs, rel));
  }

  if (specPath && fs.existsSync(specPath)) {
    checkedFiles.push(specPath);
    allViolations.push(...checkFileSte100(specPath, "SPEC.md"));
  }

  return { checkedFiles, missingFiles, violations: allViolations };
}

const isCli =
  process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href;

if (isCli) {
  const args = process.argv.slice(2);
  const allowMissing = args.includes("--allow-missing");
  const specIdx = args.indexOf("--spec");
  const specPath = specIdx >= 0 ? args[specIdx + 1] : undefined;

  const { checkedFiles, missingFiles, violations } = runSte100Check({
    allowMissing,
    specPath,
  });

  console.log(`Checked ${checkedFiles.length} file(s) for ASD-STE100 compliance.`);
  if (missingFiles.length > 0) {
    console.log(`Missing files (${missingFiles.length}): ${missingFiles.join(", ")}`);
  }
  if (violations.length > 0) {
    console.error(`Found ${violations.length} ASD-STE100 violation(s):`);
    for (const v of violations) {
      console.error(`  [${v.rule}] ${v.file}:${v.line} — ${v.detail}`);
    }
    process.exit(1);
  }
  console.log("ASD-STE100 check passed with 0 violations.");
}
