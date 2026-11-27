"use client";

import { useEffect, useRef, useState } from "react";
import "jodit/es2021/jodit.min.css";

type UploadResponse = { url?: string; error?: string };

export function BlogRichText({ initialContent, onChange }: {
  initialContent: string;
  onChange: (content: string) => void;
}) {
  const host = useRef<HTMLDivElement>(null);
  const [state, setState] = useState<"loading" | "ready" | "error">("loading");

  useEffect(() => {
    const container = host.current;
    if (!container) return;
    let active = true;
    let destroy: (() => void) | undefined;

    async function initialize() {
      try {
        const { Jodit } = await import("jodit");
        await Promise.all([
          import("jodit/esm/plugins/clean-html/clean-html.js"),
          import("jodit/esm/plugins/fullsize/fullsize.js"),
          import("jodit/esm/plugins/hr/hr.js"),
          import("jodit/esm/plugins/image-properties/image-properties.js"),
          import("jodit/esm/plugins/indent/indent.js"),
          import("jodit/esm/plugins/justify/justify.js"),
          import("jodit/esm/plugins/paste/paste.js"),
          import("jodit/esm/plugins/source/source.js"),
        ]);
        if (!active || !container) return;
        const source = document.createElement("textarea");
        source.value = initialContent;
        container.append(source);
        const editor = Jodit.make(source, {
          height: 560,
          minHeight: 380,
          placeholder: "Start writing your blog…",
          toolbarAdaptive: false,
          toolbarSticky: false,
          showXPathInStatusbar: false,
          sourceEditor: "area",
          beautifyHTML: false,
          image: { useImageEditor: false },
          buttons: [
            "undo", "redo", "|", "paragraph", "bold", "italic", "underline", "strikethrough",
            "brush", "|", "ul", "ol", "indent", "outdent", "align", "|",
            "link", "image", "table", "hr", "|", "eraser", "source", "fullsize",
          ],
          controls: {
            paragraph: { list: { p: "Paragraph", h2: "Heading 2", h3: "Heading 3", h4: "Heading 4", blockquote: "Quote" } },
            source: { tooltip: "HTML Source / Paste HTML" },
          },
          uploader: {
            url: "/api/admin/blog-image",
            filesVariableName: () => "file",
            isSuccess: (response: UploadResponse) => Boolean(response.url),
            getMessage: (response: UploadResponse) => response.error || "Image upload failed.",
            process: (response: UploadResponse) => ({
              files: response.url ? [response.url] : [],
              isImages: [true],
              path: "",
              baseurl: "",
            }),
          },
        });
        editor.editor.setAttribute("aria-label", "Article content");
        editor.events.on("change", onChange);
        destroy = () => {
          editor.events.off("change", onChange);
          editor.destruct();
        };
        setState("ready");
      } catch {
        if (active) {
          container?.replaceChildren();
          setState("error");
        }
      }
    }

    void initialize();
    return () => {
      active = false;
      destroy?.();
      container.replaceChildren();
    };
  }, [initialContent, onChange]);

  return (
    <>
      <div ref={host} />
      {state === "loading" && <p role="status" className="px-4 py-8 text-sm text-gray-500">Loading editor…</p>}
      {state === "error" && (
        <label className="block p-4 text-sm text-red-700">
          The visual editor could not load. You can edit the article HTML here.
          <textarea aria-label="Article HTML" defaultValue={initialContent} onChange={(event) => onChange(event.target.value)} className="mt-2 min-h-80 w-full rounded-lg border border-gray-300 p-3 font-mono text-gray-900" />
        </label>
      )}
    </>
  );
}
