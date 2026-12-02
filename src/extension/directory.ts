// Human-facing directory of live extension processes. No browser commands are accepted here.
import { randomUUID } from "node:crypto";
import {
  mkdirSync,
  readdirSync,
  readFileSync,
  renameSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { join } from "node:path";
import { dataDir } from "../core/launcher.ts";

export type BrowserRow = {
  session: string;
  name: string;
  state: string;
  site: string;
};
export class BrowserDirectory {
  private root = join(dataDir(), "active-browsers");
  private id = randomUUID() + ".json";
  publish(rows: BrowserRow[]) {
    const path = join(this.root, this.id);
    if (!rows.length) {
      rmSync(path, { force: true });
      return;
    }
    mkdirSync(this.root, { recursive: true, mode: 0o700 });
    writeFileSync(path + ".tmp", JSON.stringify({ pid: process.pid, rows }), {
      mode: 0o600,
    });
    renameSync(path + ".tmp", path);
  }
  peers(): BrowserRow[] {
    let names: string[];
    try {
      names = readdirSync(this.root);
    } catch {
      return [];
    }
    const rows: BrowserRow[] = [];
    for (const name of names) {
      if (name === this.id || !name.endsWith(".json")) continue;
      const path = join(this.root, name);
      try {
        const record = JSON.parse(readFileSync(path, "utf8"));
        if (!Number.isSafeInteger(record.pid) || record.pid <= 0) continue;
        try {
          process.kill(record.pid, 0);
        } catch (e) {
          if ((e as NodeJS.ErrnoException).code === "ESRCH") {
            rmSync(path, { force: true });
            continue;
          }
          throw e;
        }
        for (const row of record.rows)
          if (
            ["session", "name", "state", "site"].every(
              (k) => typeof row?.[k] === "string",
            )
          )
            rows.push(row);
      } catch {
        continue;
      }
    }
    return rows;
  }
}
