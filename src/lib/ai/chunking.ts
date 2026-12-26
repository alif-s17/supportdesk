export type ArticleChunkDraft = {
  chunkIndex: number;
  heading: string | null;
  content: string;
};

export type ChunkingOptions = {
  maxChars?: number;
  overlapChars?: number;
};

const DEFAULT_MAX_CHARS = 900;
const DEFAULT_OVERLAP_CHARS = 150;

/**
 * Splits article markdown into retrievable chunks. Sections (lines starting
 * with `#`) set the heading for following chunks; long sections are packed
 * paragraph-by-paragraph and oversized paragraphs are sliced with overlap so
 * a sentence cut at a boundary still appears whole in the next chunk.
 * Deterministic: same input always yields the same chunks.
 */
export function chunkArticleText(
  content: string,
  options: ChunkingOptions = {},
): ArticleChunkDraft[] {
  const maxChars = options.maxChars ?? DEFAULT_MAX_CHARS;
  const overlapChars = Math.min(
    options.overlapChars ?? DEFAULT_OVERLAP_CHARS,
    Math.floor(maxChars / 3),
  );

  const sections: Array<{ heading: string | null; body: string }> = [];
  let heading: string | null = null;
  let lines: string[] = [];
  const flush = () => {
    const body = lines.join("\n").trim();
    if (body) sections.push({ heading, body });
    lines = [];
  };
  for (const line of content.split(/\r?\n/)) {
    const match = /^#{1,6}\s+(.*)$/.exec(line);
    if (match) {
      flush();
      heading = match[1].trim();
    } else {
      lines.push(line);
    }
  }
  flush();

  const chunks: ArticleChunkDraft[] = [];
  for (const section of sections) {
    for (const text of packSection(section.body, maxChars, overlapChars)) {
      chunks.push({
        chunkIndex: chunks.length,
        heading: section.heading,
        content: text,
      });
    }
  }
  return chunks;
}

function packSection(
  body: string,
  maxChars: number,
  overlapChars: number,
): string[] {
  const paragraphs = body
    .split(/\n{2,}/)
    .map((p) => p.trim())
    .filter(Boolean);

  const packed: string[] = [];
  let current = "";
  const pushCurrent = () => {
    if (current) packed.push(current);
    current = "";
  };

  for (const paragraph of paragraphs) {
    if (paragraph.length > maxChars) {
      pushCurrent();
      packed.push(...sliceWithOverlap(paragraph, maxChars, overlapChars));
      continue;
    }
    if (current && current.length + 2 + paragraph.length > maxChars) {
      pushCurrent();
    }
    current = current ? `${current}\n\n${paragraph}` : paragraph;
  }
  pushCurrent();
  return packed;
}

function sliceWithOverlap(
  text: string,
  maxChars: number,
  overlapChars: number,
): string[] {
  const slices: string[] = [];
  let start = 0;
  while (start < text.length) {
    const end = Math.min(start + maxChars, text.length);
    slices.push(text.slice(start, end).trim());
    if (end === text.length) break;
    // Back up to a sentence/space boundary inside the overlap window.
    let next = end - overlapChars;
    const boundary = text.lastIndexOf(". ", end);
    if (boundary > next) next = boundary + 2;
    start = Math.max(next, start + 1);
  }
  return slices.filter(Boolean);
}
