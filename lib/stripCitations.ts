/**
 * Strip inline grounding citations like `[web: Maxpro EC Tablet 40 mg]`
 * or `[database: brand Napa]` from an LLM answer before display.
 *
 * The backend prompt now forbids them, but older answers (and any
 * model that ignores the rule) still carry them. Sources are shown
 * separately in the expandable "সূত্র" list under each bubble, so the
 * inline tags are pure clutter in the main text.
 *
 * Only bracketed tags that START with a known source prefix are
 * removed — ordinary bracketed text (e.g. "[1]") is left alone.
 */
export function stripInlineCitations(text: string): string {
  return text
    .replace(
      /\s*\[(?:database|web|scan medicines|safety report[^\]]*|monograph[^\]]*)\s*:[^\]]*\]/gi,
      "",
    )
    .replace(/[ \t]{2,}/g, " ")
    .replace(/ +\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}
