import { mkdtemp, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import type { Page } from "./page.ts";
function markdown() {
  const root = document.querySelector("main,article") || document.body;
  const clone = root.cloneNode(true) as HTMLElement;
  clone
    .querySelectorAll("script,style,nav,aside,footer,[hidden]")
    .forEach((el) => el.remove());
  clone.querySelectorAll("h1,h2,h3,h4,h5,h6,p,li,br").forEach((el) => {
    el.prepend(
      "\n" +
        (el.localName[0] === "h"
          ? "#".repeat(Number(el.localName[1])) + " "
          : el.localName === "li"
            ? "- "
            : ""),
    );
    el.append("\n");
  });
  return (clone.textContent || "")
    .replace(/[ \t]+/g, " ")
    .replace(/\n\s*\n/g, "\n\n")
    .trim();
}
export async function quick(page: Page, kind: string, maxTokens = 2000) {
  if (kind === "markdown") {
    if (!Number.isSafeInteger(maxTokens) || maxTokens < 1)
      throw new Error("Invalid token budget");
    return Buffer.from(await page.evaluate("(" + markdown.toString() + ")()"))
      .subarray(0, maxTokens * 4)
      .toString("utf8")
      .replace(/\uFFFD$/, "");
  }
  if (kind !== "pdf" && kind !== "screenshot")
    throw new Error("Unknown quick action");
  const { data } =
    kind === "pdf"
      ? await page.send("Page.printToPDF", { printBackground: true })
      : await page.send("Page.captureScreenshot", { format: "png" });
  const bytes = Buffer.from(data, "base64");
  const path = join(
    await mkdtemp(join(tmpdir(), "gentle-capture-")),
    kind === "pdf" ? "page.pdf" : "page.png",
  );
  await writeFile(path, bytes, { mode: 0o600 });
  return kind === "pdf"
    ? { path }
    : { path, width: bytes.readUInt32BE(16), height: bytes.readUInt32BE(20) };
}
