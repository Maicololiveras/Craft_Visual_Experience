import { openPairedFixture } from "../../src/embedded/paired.ts";
const fixture = await openPairedFixture(process.argv[2]);
try {
  console.log("Visor sintético abierto. Ctrl+C termina la prueba.");
  await new Promise<void>((resolve) => {
    process.once("SIGINT", resolve);
    process.once("SIGTERM", resolve);
  });
} finally {
  await fixture.close();
}
