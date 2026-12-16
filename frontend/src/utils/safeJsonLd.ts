/**
 * Safely serializes structured data for `<script type="application/ld+json">` tags,
 * escaping `<` as `\u003c` so untrusted strings cannot break out via `</script>`.
 */
export function safeJsonLd(data: unknown): string {
  return (JSON.stringify(data) ?? '').replace(/</g, '\\u003c');
}
