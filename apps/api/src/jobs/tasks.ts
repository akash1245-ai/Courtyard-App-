import type { Pool } from "pg";
import type { Logger } from "pino";
import type { Clock } from "../platform/clock";
import type { AppConfig } from "../platform/config";

export interface JobReport {
  locked: boolean;
  expiredVisits: number;
  purgedSessions: number;
  purgedRetries: number;
  purgedVisits: number;
  purgedAudit: number;
}

/** Well-known advisory lock id so only one job instance works at a time. */
export const JOB_ADVISORY_LOCK_ID = 728_001_001;

/**
 * One maintenance cycle:
 *  1. persist effective expiry for pending/approved visits whose deadline passed
 *     (system attribution is recorded in structured job logs; audit.actor_id is a
 *     NOT NULL user reference and there is no system user row);
 *  2. purge expired sessions and idempotency keys;
 *  3. optional retention purge, only when RETENTION_ENABLED=true (approved policy).
 */
export async function runJobCycle(deps: {
  pool: Pool;
  clock: Clock;
  config: AppConfig;
  logger: Logger;
}): Promise<JobReport> {
  const report: JobReport = {
    locked: false,
    expiredVisits: 0,
    purgedSessions: 0,
    purgedRetries: 0,
    purgedVisits: 0,
    purgedAudit: 0,
  };
  const client = await deps.pool.connect();
  let hasLock = false;
  try {
    const lock = await client.query<{ locked: boolean }>(
      "SELECT pg_try_advisory_lock($1) AS locked",
      [JOB_ADVISORY_LOCK_ID],
    );
    if (!lock.rows[0]?.locked) {
      return report;
    }
    hasLock = true;
    report.locked = true;

    const now = deps.clock.now();
    const nowIso = now.toISOString();

    // Commit expiry before taking session or retry locks. Skip visits already
    // being edited; effective expiry still applies and the next cycle retries.
    const expired = await client.query<{ id: string; society_id: string }>(
      `WITH candidates AS (
           SELECT id FROM visits
            WHERE status IN ('pending', 'approved') AND expires_at <= $1
            FOR UPDATE SKIP LOCKED
         )
         UPDATE visits
            SET status = 'expired', version = version + 1
           FROM candidates
          WHERE visits.id = candidates.id
          RETURNING visits.id, visits.society_id`,
      [nowIso],
    );
    report.expiredVisits = expired.rowCount ?? 0;
    if (report.expiredVisits > 0) {
      deps.logger.info(
        {
          job: "visit-expiry",
          systemActor: "scheduler",
          count: report.expiredVisits,
          visitIds: expired.rows.map((row) => row.id),
        },
        "expired stale visits",
      );
    }

    const sessions = await client.query("DELETE FROM sessions WHERE expires_at <= $1", [nowIso]);
    report.purgedSessions = sessions.rowCount ?? 0;

    const retries = await client.query("DELETE FROM retries WHERE expires_at <= $1", [nowIso]);
    report.purgedRetries = retries.rowCount ?? 0;

    if (deps.config.retentionEnabled) {
      const visitorCutoff = new Date(
        now.getTime() - deps.config.retentionVisitorDays * 24 * 60 * 60 * 1000,
      ).toISOString();
      const visits = await client.query(
        `DELETE FROM visits
            WHERE status IN ('exited', 'rejected', 'expired')
              AND expected_at < $1`,
        [visitorCutoff],
      );
      report.purgedVisits = visits.rowCount ?? 0;

      const auditCutoff = new Date(
        now.getTime() - deps.config.retentionAuditDays * 24 * 60 * 60 * 1000,
      ).toISOString();
      const audit = await client.query("DELETE FROM audit WHERE created_at < $1", [auditCutoff]);
      report.purgedAudit = audit.rowCount ?? 0;
      deps.logger.info(
        {
          job: "retention",
          purgedVisits: report.purgedVisits,
          purgedAudit: report.purgedAudit,
        },
        "retention purge completed",
      );
    }

    deps.logger.debug({ job: "maintenance", ...report }, "job cycle complete");
    return report;
  } finally {
    if (hasLock) {
      try {
        await client.query("SELECT pg_advisory_unlock($1)", [JOB_ADVISORY_LOCK_ID]);
      } catch (error) {
        deps.logger.warn({ err: error }, "failed to release job advisory lock");
      }
    }
    client.release();
  }
}
