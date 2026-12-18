import {
  parse,
  TYPE,
  type MessageFormatElement,
} from "@formatjs/icu-messageformat-parser";

export type Catalog = { [key: string]: string | Catalog };

type Contract = {
  arguments: Map<string, Set<string>>;
  selectors: Map<string, Set<string>>;
  tags: Set<string>;
};

function inspect(elements: MessageFormatElement[], contract: Contract): void {
  for (const element of elements) {
    if (element.type === TYPE.literal || element.type === TYPE.pound) continue;
    if (element.type === TYPE.tag) {
      contract.tags.add(element.value);
      inspect(element.children, contract);
      continue;
    }
    const kinds = contract.arguments.get(element.value) ?? new Set<string>();
    kinds.add(TYPE[element.type]);
    contract.arguments.set(element.value, kinds);
    if (element.type === TYPE.plural || element.type === TYPE.select) {
      const cases = contract.selectors.get(element.value) ?? new Set<string>();
      if (element.type === TYPE.plural) {
        cases.add(`type:${element.pluralType}`);
        cases.add(`offset:${element.offset}`);
      }
      for (const key of Object.keys(element.options)) {
        if (element.type === TYPE.select || key.startsWith("=")) cases.add(key);
      }
      contract.selectors.set(element.value, cases);
      for (const option of Object.values(element.options))
        inspect(option.value, contract);
    }
  }
}

function flatten(catalog: Catalog, prefix = ""): Map<string, string> {
  const messages = new Map<string, string>();
  for (const [name, value] of Object.entries(catalog)) {
    const key = prefix ? `${prefix}.${name}` : name;
    if (!name || name.includes("."))
      throw new Error(`Invalid message key ${key}`);
    if (typeof value === "string") {
      if (!value.trim()) throw new Error(`Empty message at ${key}`);
      messages.set(key, value);
    } else if (value && typeof value === "object" && !Array.isArray(value)) {
      for (const [nestedKey, message] of flatten(value, key))
        messages.set(nestedKey, message);
    } else throw new Error(`Invalid message at ${key}`);
  }
  return messages;
}

function contract(message: string): string {
  const result: Contract = {
    arguments: new Map(),
    selectors: new Map(),
    tags: new Set(),
  };
  inspect(parse(message), result);
  return JSON.stringify({
    arguments: [...result.arguments.entries()]
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([name, kinds]) => [name, [...kinds].sort()]),
    selectors: [...result.selectors.entries()]
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([name, cases]) => [name, [...cases].sort()]),
    tags: [...result.tags].sort(),
  });
}

export function validateCatalog(
  reference: Catalog,
  candidate: Catalog,
): string[] {
  const expected = flatten(reference);
  const actual = flatten(candidate);
  const errors: string[] = [];
  for (const key of new Set([...expected.keys(), ...actual.keys()])) {
    const original = expected.get(key);
    const translation = actual.get(key);
    if (original === undefined) {
      errors.push(`${key}: unexpected message`);
      continue;
    }
    if (translation === undefined) {
      errors.push(`${key}: missing message`);
      continue;
    }
    try {
      if (contract(original) !== contract(translation))
        errors.push(`${key}: argument or rich-text tag contract differs`);
    } catch (error) {
      errors.push(
        `${key}: invalid ICU message (${error instanceof Error ? error.message : String(error)})`,
      );
    }
  }
  return errors;
}
