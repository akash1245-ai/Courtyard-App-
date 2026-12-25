import { LIMITS } from "@courtyard/contracts";

/** Keep a plain filename, with no path, control characters, or misleading extension. */
export function safeFilename(filename: string, mime: string): string {
  const basename = filename.split(/[/\\]/).pop() ?? "";
  const cleaned = basename
    .replace(/[\p{Cc}\p{Cf}\p{Cs}<>:"|?*]/gu, "_")
    .trim()
    .replace(/^\.+|[. ]+$/g, "");
  const extension = mime === "image/jpeg" ? ".jpg" : mime === "image/png" ? ".png" : ".pdf";
  const suffix = mime === "image/jpeg" && /\.jpeg$/i.test(cleaned) ? ".jpeg" : extension;
  const stem = (cleaned.replace(/\.[^.]+$/, "") || "attachment")
    .replace(/[. ]+$/g, "")
    .replace(/^(con|prn|aux|nul|com[1-9]|lpt[1-9])(?=\.|$)/i, "_$&");
  const bounded = stem.slice(0, LIMITS.filenameMax - suffix.length).replace(/\p{Cs}$/u, "");
  return `${bounded}${suffix}`;
}

/** Encode the download name and supply an ASCII fallback for older clients. */
export function attachmentDisposition(filename: string): string {
  const fallback = filename.replace(/[^a-zA-Z0-9_. -]/g, "_");
  const encoded = encodeURIComponent(filename).replace(
    /['()*]/g,
    (char) => `%${char.charCodeAt(0).toString(16).toUpperCase()}`,
  );
  return `attachment; filename="${fallback}"; filename*=UTF-8''${encoded}`;
}
