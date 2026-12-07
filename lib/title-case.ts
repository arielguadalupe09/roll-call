// Title Case for headings and labels ("Class analytics" -> "Class
// Analytics", "Attendance by class" -> "Attendance by Class"). Small
// words stay lowercase unless first or last; a word that already has a
// capital after its first letter (BS, QR, CSS, iPhone, A.Y.) is kept as
// typed, so names and codes aren't touched; hyphenated words capitalize
// each part ("Check-in" -> "Check-In").
const MINOR = new Set([
  "a", "an", "the", "and", "or", "but", "nor", "of", "in", "on", "at", "to", "for", "by", "per", "vs", "via", "with", "from", "as", "into",
]);

function capPart(part: string): string {
  return part.replace(/^(\W*)(\p{Ll})/u, (_, pre: string, c: string) => pre + c.toLocaleUpperCase());
}

export function titleCase(text: string): string {
  const words = text.split(/(\s+)/);
  const real = words.map((w, i) => ({ w, i })).filter(({ w }) => w.trim());
  const first = real[0]?.i;
  const last = real[real.length - 1]?.i;
  return words
    .map((w, i) => {
      if (!w.trim()) return w;
      const bare = w.replace(/^\W+|\W+$/g, "");
      // Already deliberately cased (an acronym or a name): keep.
      if (/\p{Lu}/u.test(bare.slice(1))) return w;
      // Email addresses, links, codes with digits mixed in: keep.
      if (/[@/]|\d\p{L}|\p{L}\d/u.test(bare)) return w;
      if (i !== first && i !== last && MINOR.has(bare.toLowerCase())) return w.toLowerCase();
      return w.split("-").map(capPart).join("-");
    })
    .join("");
}

// For React children: only plain strings are changed.
export function titleCaseNode<T>(node: T): T {
  return (typeof node === "string" ? titleCase(node) : node) as T;
}
