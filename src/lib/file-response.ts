import { NextResponse } from "next/server";

function contentDisposition(filename: string, disposition: "inline" | "attachment") {
  const ascii = filename.replace(/[^\x20-\x7E]/g, "_").replace(/["\\]/g, "_");
  return `${disposition}; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(filename)}`;
}

/** Serve a private binary file with hardened response headers. */
export function binaryResponse(
  buffer: Buffer,
  options: {
    mimeType: string;
    filename: string;
    cacheControl?: string;
    disposition?: "inline" | "attachment";
  },
) {
  return new NextResponse(new Uint8Array(buffer), {
    status: 200,
    headers: {
      "Content-Type": options.mimeType,
      "Content-Length": String(buffer.length),
      "Content-Disposition": contentDisposition(options.filename || "document", options.disposition ?? "inline"),
      "Cache-Control": options.cacheControl ?? "private, no-store, max-age=0",
      "X-Content-Type-Options": "nosniff",
      "Content-Security-Policy": "default-src 'none'; img-src 'self' data:; style-src 'unsafe-inline'; sandbox",
    },
  });
}
