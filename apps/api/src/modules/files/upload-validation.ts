import { ERROR_CODES, MAX_FILE_BYTES, MAX_IMAGE_PIXELS } from "@courtyard/contracts";
import { PDFDocument } from "pdf-lib";
import sharp from "sharp";
import { AppError, fileTooLarge } from "../../platform/errors";
import type { MultipartFile } from "../../platform/multipart";
import { safeFilename } from "./filename";

export interface ValidatedUpload {
  buffer: Buffer;
  filename: string;
  mimetype: string;
}

const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const JPEG_SIGNATURE = Buffer.from([0xff, 0xd8, 0xff]);
const PDF_SIGNATURE = Buffer.from("%PDF-");

function invalidFile(file: MultipartFile, message: string): AppError {
  return new AppError(422, ERROR_CODES.INVALID_FILE, message, {
    fields: [{ path: file.field, message }],
  });
}

/** Validate local development/test uploads. No production uploads may bypass an approved scanner. */
export async function validateUpload(
  file: MultipartFile,
  options: { allowPdf: boolean; production: boolean },
): Promise<ValidatedUpload> {
  const { data, mimeType } = file;
  if (data.length === 0) throw invalidFile(file, "The uploaded file is empty.");
  if (data.length > MAX_FILE_BYTES) throw fileTooLarge();

  const format = mimeType === "image/jpeg" ? "jpeg" : mimeType === "image/png" ? "png" : null;
  const pdf = options.allowPdf && mimeType === "application/pdf";
  if (!format && !pdf) {
    const allowed = options.allowPdf ? "JPEG, PNG, or PDF" : "JPEG or PNG";
    throw new AppError(415, ERROR_CODES.FILE_TYPE_UNSUPPORTED, `Choose a ${allowed} file.`);
  }
  if (options.production) {
    throw new AppError(503, ERROR_CODES.SERVICE_UNAVAILABLE, "File uploads are unavailable.");
  }

  const signature =
    format === "jpeg" ? JPEG_SIGNATURE : format === "png" ? PNG_SIGNATURE : PDF_SIGNATURE;
  if (!data.subarray(0, signature.length).equals(signature)) {
    throw invalidFile(file, "The file contents do not match its format.");
  }

  let buffer = data;
  if (format) {
    try {
      const image = sharp(data, {
        limitInputPixels: MAX_IMAGE_PIXELS,
        failOn: "warning",
        autoOrient: true,
      });
      const { width, height, format: detectedFormat } = await image.metadata();
      if (detectedFormat !== format || !width || !height) {
        throw invalidFile(file, "The file contents do not match its format.");
      }
      if (width * height > MAX_IMAGE_PIXELS) {
        throw fileTooLarge("Images must be 20 megapixels or smaller.");
      }
      buffer = await image.toFormat(format).toBuffer();
    } catch (error) {
      if (error instanceof AppError) throw error;
      throw invalidFile(file, "The image could not be read.");
    }
  } else {
    // Structural inspection only; this neither sanitizes nor scans the PDF for malware.
    if (!/%%EOF[ \t\f\r\n]*$/.test(data.subarray(-1024).toString("latin1"))) {
      throw invalidFile(file, "The PDF could not be read.");
    }
    try {
      const document = await PDFDocument.load(data, {
        updateMetadata: false,
        throwOnInvalidObject: true,
      });
      if (document.getPageCount() === 0) throw invalidFile(file, "The PDF must contain a page.");
    } catch (error) {
      if (error instanceof AppError) throw error;
      throw invalidFile(file, "The PDF could not be read.");
    }
  }

  if (buffer.length > MAX_FILE_BYTES) throw fileTooLarge();
  return { buffer, filename: safeFilename(file.filename, mimeType), mimetype: mimeType };
}
