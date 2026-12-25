import { createInterface } from "node:readline/promises";
import { emailSchema, passwordSchema } from "@courtyard/contracts";
import { bootstrap, bootstrapArgs, resetPassword } from "./modules/identity/operator";
import { loadConfig } from "./platform/config";

const usage = `Usage:
  pnpm --filter @courtyard/api cli bootstrap "<society>" "<address>" "<time zone>" "<admin name>" "<admin email>" "<guard name>" "<guard email>"
  pnpm --filter @courtyard/api cli reset-password "<account email>"

Run from a trusted terminal with access to the intended database. Passwords are entered without echo.`;

class CliError extends Error {}

async function askPassword(label: string): Promise<string> {
  if (!process.stdin.isTTY || !process.stderr.isTTY) {
    throw new CliError("Password entry requires an interactive terminal.");
  }
  const signal = new AbortController();
  // Terminal editing enables raw input. With no output stream, readline cannot echo it.
  const terminal = createInterface({ input: process.stdin, terminal: true, historySize: 0 });
  terminal.once("close", () => signal.abort());
  terminal.once("SIGINT", () => signal.abort());
  async function hiddenQuestion(prompt: string): Promise<string> {
    process.stderr.write(prompt);
    try {
      return await terminal.question("", { signal: signal.signal });
    } catch {
      throw new CliError("Password entry cancelled.");
    } finally {
      process.stderr.write("\n");
    }
  }
  try {
    const password = await hiddenQuestion(`${label}: `);
    const checked = passwordSchema.safeParse(password);
    if (!checked.success)
      throw new CliError(checked.error.issues[0]?.message ?? "Invalid password.");
    if ((await hiddenQuestion(`Confirm ${label.toLowerCase()}: `)) !== password) {
      throw new CliError("Passwords did not match.");
    }
    return password;
  } finally {
    terminal.close();
  }
}

async function main([command, ...args]: string[]): Promise<void> {
  if (command === "--help" || command === "-h") {
    console.log(usage);
    return;
  }
  if (command === "bootstrap") {
    const result = bootstrapArgs.safeParse(args);
    if (!result.success) throw new CliError(`Provide valid bootstrap arguments.\n${usage}`);
    if (result.data[4] === result.data[6])
      throw new CliError("Use different administrator and guard emails.");
    const config = loadConfig();
    const admin = await askPassword("Administrator password");
    const guard = await askPassword("Guard password");
    const societyId = await bootstrap(config, result.data, admin, guard);
    console.log(`Created society ${societyId}, its administrator and its guard.`);
    return;
  }
  if (command === "reset-password") {
    const email = emailSchema.safeParse(args[0]);
    if (args.length !== 1 || !email.success) throw new CliError("Provide a valid account email.");
    const config = loadConfig();
    const password = await askPassword("New password");
    if (!(await resetPassword(config, email.data, password)))
      throw new CliError("Account not found.");
    console.log("Password reset. Existing sessions were revoked.");
    return;
  }
  throw new CliError(usage);
}

main(process.argv.slice(2)).catch((error: unknown) => {
  if (error instanceof CliError) {
    console.error(error.message);
  } else if (error && typeof error === "object" && "code" in error && error.code === "23505") {
    console.error("One of those email addresses already has an account.");
  } else {
    console.error(
      "The command could not complete. Check the API configuration and database availability.",
    );
  }
  process.exitCode = 1;
});
