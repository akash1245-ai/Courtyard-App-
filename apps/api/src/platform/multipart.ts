import { Transform } from "node:stream";
import { MAX_FILE_BYTES, MAX_MULTIPART_BYTES } from "@courtyard/contracts";
import Busboy from "busboy";
import type { Request } from "express";
import {
  badRequest,
  fileTooLarge,
  payloadTooLarge,
  unsupportedMedia,
  validationFailed,
} from "./errors";

export interface MultipartFile {
  field: string;
  filename: string;
  mimeType: string;
  data: Buffer;
}

export interface ParsedMultipart {
  fields: Record<string, string | string[]>;
  files: MultipartFile[];
}

export interface MultipartOptions {
  allowedFields: string[];
  /** Fields that may repeat and are collected into arrays (blockIds, keepFileIds). */
  arrayFields?: string[];
  /** Allowed file field names and their maximum counts. */
  fileFields?: Record<string, { maxCount: number }>;
  maxFileBytes?: number;
  maxTotalBytes?: number;
  maxFieldBytes?: number;
}

/**
 * Stream a bounded multipart/form-data request using Busboy. Rejects unknown
 * fields, unexpected/extra file parts, oversized fields/files/requests and
 * malformed payloads before any database work happens. Bytes stay in memory
 * only for the duration of the request.
 */
export function parseMultipart(req: Request, options: MultipartOptions): Promise<ParsedMultipart> {
  return new Promise<ParsedMultipart>((resolve, reject) => {
    const contentType = req.headers["content-type"] ?? "";
    if (!contentType.toLowerCase().startsWith("multipart/form-data")) {
      reject(unsupportedMedia("Expected a multipart/form-data request."));
      return;
    }

    const maxTotalBytes = options.maxTotalBytes ?? MAX_MULTIPART_BYTES;
    const maxFileBytes = options.maxFileBytes ?? MAX_FILE_BYTES;
    const maxFieldBytes = options.maxFieldBytes ?? 16 * 1024;
    const contentLength = Number(req.headers["content-length"] ?? "0");
    if (Number.isFinite(contentLength) && contentLength > maxTotalBytes) {
      reject(payloadTooLarge("Uploads are limited to 16 MiB per request."));
      return;
    }

    let busboy: ReturnType<typeof Busboy>;
    try {
      busboy = Busboy({
        headers: req.headers,
        defParamCharset: "utf8",
        limits: {
          fieldNameSize: 200,
          fieldSize: maxFieldBytes,
          fields: 64,
          fileSize: maxFileBytes + 1,
          files: 6,
          parts: 80,
          headerPairs: 400,
        },
      });
    } catch {
      reject(unsupportedMedia("Malformed multipart request."));
      return;
    }

    const allowedFields = new Set(options.allowedFields);
    const arrayFields = new Set(options.arrayFields ?? []);
    const fileFields = options.fileFields ?? {};

    const fields: Record<string, string | string[]> = {};
    const files: MultipartFile[] = [];
    const fileCounts: Record<string, number> = {};
    let pendingFiles = 0;
    let closed = false;
    let settled = false;

    const limiter = new Transform({
      transform(chunk: Buffer, _encoding, callback) {
        if (settled) {
          callback();
          return;
        }
        totalBytes += chunk.length;
        if (totalBytes > maxTotalBytes) {
          callback(payloadTooLarge("Uploads are limited to 16 MiB per request."));
          return;
        }
        callback(null, chunk);
      },
    });
    let totalBytes = 0;

    const onAborted = () => fail(badRequest("The upload was interrupted."));
    const onRequestError = () => fail(badRequest("The upload could not be read."));

    function detach(): void {
      req.unpipe(limiter);
      limiter.unpipe(busboy);
      req.removeListener("aborted", onAborted);
      req.removeListener("error", onRequestError);
      try {
        req.resume();
      } catch {
        // Socket may already be gone.
      }
    }

    function fail(error: unknown): void {
      if (settled) return;
      settled = true;
      detach();
      reject(error);
    }

    function maybeResolve(): void {
      if (settled || !closed || pendingFiles > 0) return;
      settled = true;
      detach();
      resolve({ fields, files });
    }

    limiter.on("error", (error) => fail(error));
    req.on("aborted", onAborted);
    req.on("error", onRequestError);

    busboy.on("field", (name, value, info) => {
      if (settled) return;
      if (!allowedFields.has(name)) {
        fail(validationFailed([{ path: name, message: "Unexpected form field." }]));
        return;
      }
      if (info?.valueTruncated) {
        fail(payloadTooLarge("A form field is too long."));
        return;
      }
      if (arrayFields.has(name)) {
        const existing = fields[name];
        if (existing === undefined) fields[name] = [value];
        else if (Array.isArray(existing)) existing.push(value);
        else fields[name] = [existing, value];
        return;
      }
      if (fields[name] !== undefined) {
        fail(validationFailed([{ path: name, message: "Provide this field once." }]));
        return;
      }
      fields[name] = value;
    });

    busboy.on("file", (name, stream, info) => {
      if (settled) {
        stream.resume();
        return;
      }
      const spec = Object.hasOwn(fileFields, name) ? fileFields[name] : undefined;
      if (!spec) {
        stream.resume();
        fail(validationFailed([{ path: name, message: "Unexpected file part." }]));
        return;
      }
      const count = (fileCounts[name] ?? 0) + 1;
      fileCounts[name] = count;
      if (count > spec.maxCount) {
        stream.resume();
        fail(
          validationFailed([
            {
              path: name,
              message:
                spec.maxCount === 1
                  ? "Only one file is allowed here."
                  : `At most ${spec.maxCount} files are allowed.`,
            },
          ]),
        );
        return;
      }

      pendingFiles += 1;
      const chunks: Buffer[] = [];
      let size = 0;
      let streamDone = false;

      stream.on("limit", () => {
        streamDone = true;
        pendingFiles -= 1;
        stream.resume();
        fail(fileTooLarge("Each file must be 5 MiB or smaller."));
      });
      stream.on("data", (chunk: Buffer) => {
        if (settled || streamDone) return;
        size += chunk.length;
        if (size > maxFileBytes) {
          streamDone = true;
          pendingFiles -= 1;
          fail(fileTooLarge("Each file must be 5 MiB or smaller."));
          return;
        }
        chunks.push(chunk);
      });
      stream.on("error", () => {
        if (!streamDone) {
          streamDone = true;
          pendingFiles -= 1;
        }
        fail(badRequest("The uploaded file could not be read."));
      });
      stream.on("end", () => {
        if (!streamDone) {
          streamDone = true;
          pendingFiles -= 1;
        }
        if (settled) return;
        files.push({
          field: name,
          filename: info.filename ?? "",
          mimeType: (info.mimeType ?? "").toLowerCase(),
          data: Buffer.concat(chunks, size),
        });
        maybeResolve();
      });
    });

    busboy.on("filesLimit", () => {
      fail(validationFailed([{ path: "files", message: "Too many files were provided." }]));
    });
    busboy.on("fieldsLimit", () => {
      fail(validationFailed([{ path: "fields", message: "Too many form fields were provided." }]));
    });
    busboy.on("partsLimit", () => {
      fail(validationFailed([{ path: "parts", message: "Too many parts were provided." }]));
    });
    busboy.on("error", () => {
      fail(badRequest("Malformed multipart request."));
    });
    busboy.on("close", () => {
      closed = true;
      maybeResolve();
    });

    req.pipe(limiter).pipe(busboy);
  });
}
