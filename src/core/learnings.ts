import { appendFile, mkdir, readFile, stat } from "node:fs/promises";
import { join } from "node:path";
import { createHash } from "node:crypto";
import { dataDir } from "./launcher.ts";
import type { Row } from "./snapshot.ts";
type Entry = { key: string; row: Row | null };
export class Learnings {
  private cache = new Map<string, { stamp: string; rows: Map<string, Row> }>();
  private dir: string;
  constructor(dir = join(dataDir(), "learnings")) {
    this.dir = dir;
  }
  private path(site: string) {
    return join(
      this.dir,
      createHash("sha256").update(new URL(site).origin).digest("hex") +
        ".jsonl",
    );
  }
  async entries(site: string) {
    const file = this.path(site);
    const meta = await stat(file).catch((e) => {
      if (e.code !== "ENOENT") throw e;
    });
    const stamp = meta ? meta.mtimeMs + "/" + meta.size : "missing";
    const cached = this.cache.get(file);
    if (cached?.stamp === stamp) return cached.rows;
    const rows = new Map<string, Row>();
    for (const line of (meta ? await readFile(file, "utf8") : "").split("\n")) {
      if (!line) continue;
      let e: Entry;
      try {
        e = JSON.parse(line);
      } catch {
        continue;
      }
      if (!e || typeof e.key !== "string") continue;
      if (e.row === null) rows.delete(e.key);
      else if (
        e.row &&
        [e.row.name, e.row.role, e.row.loc].every((v) => typeof v === "string")
      )
        rows.set(e.key, e.row);
    }
    this.cache.set(file, { stamp, rows });
    return rows;
  }
  async record(site: string, key: string, row: Row | null) {
    const before = (await this.entries(site)).get(key);
    const clean = row && { role: row.role, name: row.name, loc: row.loc };
    if (JSON.stringify(before || null) === JSON.stringify(clean)) return;
    await mkdir(this.dir, { recursive: true, mode: 0o700 });
    await appendFile(
      this.path(site),
      JSON.stringify({ key, row: clean }) + "\n",
      { mode: 0o600 },
    );
    this.cache.delete(this.path(site));
  }
}
