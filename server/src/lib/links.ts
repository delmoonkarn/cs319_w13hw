import { z } from "zod";

/** Same rules as the frontend form: 1-40 characters. */
export const linkLabel = z.string().trim().min(1, "Enter a name").max(40, "Name is at most 40 characters");

/**
 * An http(s) link. A missing scheme gets "https://"; javascript: or data: links are refused,
 * and a host without a dot ("https://netflix") is almost always a typo.
 */
export const linkUrl = z
  .string()
  .trim()
  .min(1, "Enter a link")
  .transform((raw, ctx) => {
    const withScheme = /^[a-z][a-z\d+.-]*:/i.test(raw) ? raw : `https://${raw}`;
    let url: URL;
    try {
      url = new URL(withScheme);
    } catch {
      ctx.addIssue({ code: "custom", message: "Not a valid link" });
      return z.NEVER;
    }
    const okProtocol = url.protocol === "https:" || url.protocol === "http:";
    const okHost = url.hostname.includes(".") || url.hostname === "localhost";
    if (/\s/.test(raw) || !okProtocol || !okHost) {
      ctx.addIssue({ code: "custom", message: "Use an http(s) link, like https://www.netflix.com/..." });
      return z.NEVER;
    }
    return url.href;
  });

export const toApiLink = (l: { id: number; animeId: number; label: string; url: string }) => ({
  id: l.id,
  animeId: l.animeId,
  label: l.label,
  url: l.url,
});
