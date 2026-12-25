import { Router } from "express";
import { queryOne } from "../../platform/db";
import { forbidden, notFound } from "../../platform/errors";
import { parseUuidParam } from "../../platform/validate";
import type { AppDeps } from "../../types/auth";
import { noticeVisibilityParams, noticeVisibilitySql } from "../notices/queries";
import { withActor } from "../society/transaction";
import { attachmentDisposition, safeFilename } from "./filename";

interface FileRow {
  filename: string;
  mime: string;
  content: Buffer;
}

/** Serve an attachment only to an authenticated actor who can view its parent. */
export function createFilesRouter(deps: AppDeps): Router {
  const router = Router();
  router.get("/files/:id", async (req, res) => {
    const file = await withActor(deps, req, async (client, actor) => {
      if (actor.role !== "admin" && actor.role !== "resident") throw forbidden();
      const id = parseUuidParam(req);
      const row = await queryOne<FileRow>(
        client,
        `SELECT f.filename, f.mime, f.content
           FROM files f
          WHERE f.society_id = $1::uuid AND f.id = $4::uuid
            AND (
              EXISTS (
                SELECT 1 FROM notices n
                WHERE n.society_id = f.society_id AND n.id = f.notice_id
                  AND (${noticeVisibilitySql})
              )
              OR EXISTS (
                SELECT 1 FROM complaints c
                WHERE c.society_id = f.society_id AND c.id = f.complaint_id
                  AND ($2::text = 'admin' OR ($2::text = 'resident' AND c.author_id = $5::uuid))
              )
            )`,
        [...noticeVisibilityParams(actor), id, actor.id],
      );
      if (!row) throw notFound();
      return row;
    });

    res.set({
      "Cache-Control": "private, no-store",
      "Content-Disposition": attachmentDisposition(safeFilename(file.filename, file.mime)),
      "Content-Type": "application/octet-stream",
      "X-Content-Type-Options": "nosniff",
    });
    res.send(file.content);
  });
  return router;
}
