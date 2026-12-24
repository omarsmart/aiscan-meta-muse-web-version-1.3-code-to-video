// @ts-nocheck
// Shared paste-chunk core — SINGLE SOURCE OF TRUTH for Studio and the Web AI
// Companion userscript. This file is intentionally ANNOTATION-FREE TypeScript
// (i.e. valid plain JavaScript): companion-script.ts imports it via Vite ?raw,
// strips the `export ` keywords, and injects it into the generated classic
// userscript. Do NOT add type annotations, imports, or module-scope side
// effects here. Studio consumers get types through the typed re-exports in
// pack-chunker.ts. Keep behavior byte-identical to the legacy Studio chunker.

export function chunkHeaderBanner(part, total) {
  if (total <= 1) return '';
  if (part < total) {
    const rem = total - part;
    return (
      `[AISCAN CONTEXT — PART ${part} OF ${total} — DO NOT EXECUTE YET]\n`
      + `Hold this chunk in context. ${rem} more part(s) will follow.\n`
      + `Reply ONLY with: "Received Part ${part}/${total} — ready for Part ${part + 1}."\n`
      + `Do NOT summarize, analyze, plan, or write code until you receive "[PART ${total} OF ${total} — FINAL]".\n`
      + `--- BEGIN PART ${part}/${total} ---\n\n`
    );
  }
  return (
    `[AISCAN CONTEXT — PART ${total} OF ${total} — FINAL]\n`
    + `All ${total} parts have now been delivered. Combine Parts 1-${total} and proceed with the instructions/task.\n`
    + `--- BEGIN PART ${total}/${total} ---\n\n`
  );
}

export function chunkFooterBanner(part, total) {
  if (total <= 1) return '';
  if (part < total) {
    const rem = total - part;
    return (
      `\n--- END PART ${part}/${total} ---\n`
      + `[WAIT — PART ${part} OF ${total} ONLY. ${rem} MORE PART(S) COMING. `
      + `Reply ONLY: "Received Part ${part}/${total} — ready for Part ${part + 1}."]\n`
    );
  }
  return (
    `\n--- END PART ${total}/${total} ---\n`
    + `[ALL ${total}/${total} PARTS RECEIVED — FINAL CHUNK COMPLETE. You can go ahead now.]\n`
  );
}

const DISK_HEAD_RE = /^\[AISCAN CONTEXT — PART \d+ OF \d+ — [^\]]+\]\n[\s\S]*?--- BEGIN PART \d+\/\d+ ---\n\n/;
const DISK_FOOT_RE = /\n--- END PART \d+\/\d+ ---\n\[(?:WAIT|ALL) [^\]]+\]\n?$/;

export function stripDiskChunkBanners(text) {
  return text.replace(DISK_HEAD_RE, '').replace(DISK_FOOT_RE, '');
}

function splitIntoLogicalBlocks(text) {
  const sectionMarker = '\n# ============================================================\n';
  const sections = [];
  let pos = 0;
  while (pos < text.length) {
    const next = text.indexOf(sectionMarker, pos);
    if (next === -1) {
      sections.push(text.slice(pos));
      break;
    }
    if (next > pos) sections.push(text.slice(pos, next + 1));
    pos = next + 1;
  }

  const blocks = [];
  for (const sec of sections) {
    const fileMarker = '\n### ';
    let fp = 0;
    while (fp < sec.length) {
      const next = sec.indexOf(fileMarker, fp);
      if (next === -1) {
        blocks.push(sec.slice(fp));
        break;
      }
      if (next > fp) blocks.push(sec.slice(fp, next + 1));
      fp = next + 1;
    }
  }
  return blocks.filter((b) => b.length > 0);
}

function splitOversizedBlock(block, bodyLimit) {
  const contNote = '[...continued from previous part...]\n';
  const lines = block.split('\n');
  const out = [];
  let buf = '';

  const pushPiece = (piece) => {
    if (!piece) return;
    const prefix = out.length > 0 && !piece.startsWith(contNote) ? contNote : '';
    const candidate = prefix + piece;
    if (candidate.length <= bodyLimit) {
      out.push(candidate);
      return;
    }
    const maxSlice = Math.max(120, bodyLimit - prefix.length);
    for (let i = 0; i < piece.length; i += maxSlice) {
      const pfx = out.length > 0 ? contNote : '';
      out.push(pfx + piece.slice(i, i + Math.max(80, bodyLimit - pfx.length)));
    }
  };

  for (let i = 0; i < lines.length; i++) {
    const line = i < lines.length - 1 ? `${lines[i]}\n` : lines[i];
    const activeLimit = out.length > 0 ? Math.max(120, bodyLimit - contNote.length) : bodyLimit;
    if (line.length > activeLimit) {
      if (buf) {
        pushPiece(buf);
        buf = '';
      }
      pushPiece(line);
      continue;
    }
    if (buf && buf.length + line.length > activeLimit) {
      pushPiece(buf);
      buf = line;
    } else {
      buf += line;
    }
  }
  if (buf) pushPiece(buf);
  return out;
}

export function splitPackForPaste(rawText, charLimit) {
  const clean = stripDiskChunkBanners(rawText);
  if (!charLimit || charLimit <= 0 || clean.length <= charLimit) {
    return [{
      part: 1,
      total: 1,
      text: rawText,
      rawChars: rawText.length,
      approxTokens: Math.round(rawText.length / 4),
    }];
  }

  const estDigits = Math.max(2, String(Math.ceil(clean.length / Math.max(200, charLimit - 420))).length);
  const samplePad = Math.max(
    chunkHeaderBanner(10 ** estDigits - 1, 10 ** estDigits - 1).length
    + chunkFooterBanner(10 ** estDigits - 1, 10 ** estDigits - 1).length,
    460,
  );
  const bodyLimit = Math.max(200, charLimit - samplePad - 16);

  const rawBlocks = splitIntoLogicalBlocks(clean);
  const units = [];
  for (const blk of rawBlocks) {
    if (blk.length <= bodyLimit) units.push(blk);
    else units.push(...splitOversizedBlock(blk, bodyLimit));
  }

  const bodies = [];
  let cur = '';
  for (const u of units) {
    if (cur && cur.length + u.length > bodyLimit) {
      bodies.push(cur);
      cur = u;
    } else {
      cur += u;
    }
  }
  if (cur) bodies.push(cur);

  if (bodies.length <= 1) {
    return [{
      part: 1,
      total: 1,
      text: clean,
      rawChars: clean.length,
      approxTokens: Math.round(clean.length / 4),
    }];
  }

  const total = bodies.length;
  return bodies.map((body, idx) => {
    const part = idx + 1;
    const text = chunkHeaderBanner(part, total) + body + chunkFooterBanner(part, total);
    return {
      part,
      total,
      text,
      rawChars: body.length,
      approxTokens: Math.round(text.length / 4),
    };
  });
}
