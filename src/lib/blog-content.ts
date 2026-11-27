const escaped: Record<string, string> = {
  "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
};

export function legacyBlogToHtml(content: string) {
  return content.split(/\n\s*\n/).map((block) => {
    const text = block.trim().replace(/[&<>"']/g, (character) => escaped[character]);
    if (!text) return "";
    if (text.startsWith("## ")) return `<h2>${text.slice(3)}</h2>`;
    if (text.startsWith("### ")) return `<h3>${text.slice(4)}</h3>`;
    return `<p>${text}</p>`;
  }).join("\n");
}
