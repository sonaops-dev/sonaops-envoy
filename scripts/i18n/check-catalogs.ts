import { readFile } from "node:fs/promises";
import { defaultLocale, locales } from "../../src/i18n/locales";
import { validateCatalog, type Catalog } from "./catalog-contract";

async function readCatalog(locale: string): Promise<Catalog> {
  return JSON.parse(
    await readFile(`messages/${locale}.json`, "utf8"),
  ) as Catalog;
}

async function main() {
  const reference = await readCatalog(defaultLocale);
  const failures: string[] = [];
  for (const locale of locales) {
    if (locale === defaultLocale) continue;
    const catalog = await readCatalog(locale);
    failures.push(
      ...validateCatalog(reference, catalog).map(
        (error) => `${locale}: ${error}`,
      ),
    );
  }
  if (failures.length) throw new Error(failures.join("\n"));
  console.log(`Validated ${locales.length} message catalogs.`);
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
