import { Signal } from "@axiom/events";
import { assert } from "@axiom/utils";

type LocaleValue = string | readonly string[] | LocaleDict;

export interface LocaleDict {
  readonly [key: string]: LocaleValue;
}

export type LocaleNamespaces = Record<string, LocaleDict>;

type LocaleShapeItem<V> = V extends string ? string : LocaleShapeBranch<V>;
type LocaleShapeBranch<V> = V extends readonly string[] ? readonly string[] : LocaleShapeObject<V>;
type LocaleShapeObject<V> = V extends LocaleDict ? LocaleShape<V> : never;

export type LocaleShape<T extends LocaleDict> = {
  readonly [K in keyof T]: LocaleShapeItem<T[K]>;
};

export type LocaleBundleShape<T extends LocaleNamespaces> = {
  readonly [N in keyof T]: LocaleShape<T[N]>;
};

type StringLeaf<K extends string, V> = V extends string ? K : StringBranch<K, V>;
type StringBranch<K extends string, V> = V extends readonly string[] ? never : StringNested<K, V>;
type StringNested<K extends string, V> = V extends LocaleDict ? `${K}.${LocaleKey<V>}` : never;

export type LocaleKey<T extends LocaleDict> = {
  [K in keyof T & string]: StringLeaf<K, T[K]>;
}[keyof T & string];

type ListLeaf<K extends string, V> = V extends readonly string[] ? K : ListBranch<K, V>;
type ListBranch<K extends string, V> = V extends string ? never : ListNested<K, V>;
type ListNested<K extends string, V> = V extends LocaleDict ? `${K}.${LocaleListKey<V>}` : never;

export type LocaleListKey<T extends LocaleDict> = {
  [K in keyof T & string]: ListLeaf<K, T[K]>;
}[keyof T & string];

export type LocaleParams = Record<string, string | number>;

function resolveValue(dict: LocaleDict, path: string): LocaleValue | undefined {
  let current: LocaleValue | undefined = dict;
  for (const segment of path.split(".")) {
    if (current === undefined || typeof current === "string" || Array.isArray(current)) return undefined;
    current = (current as LocaleDict)[segment];
  }
  return current;
}

function interpolate(template: string, params: LocaleParams) {
  return template.replace(/\{(\w+)\}/g, (match, name: string) => {
    const value = params[name];
    return value !== undefined ? String(value) : match;
  });
}

export function createI18n<const Base extends LocaleNamespaces, const Code extends string>(
  locales: Record<Code, LocaleBundleShape<Base>>,
  defaultLocale: Code,
) {
  let current: Code = defaultLocale;
  const onChange = new Signal<Code>();

  function lookup<N extends keyof Base & string>(namespace: N, path: string) {
    const active = resolveValue(locales[current][namespace], path);
    if (active !== undefined) return active;
    return resolveValue(locales[defaultLocale][namespace], path);
  }

  function t<N extends keyof Base & string>(namespace: N, key: LocaleKey<Base[N]>, params?: LocaleParams): string {
    const value = lookup(namespace, key);
    assert(typeof value === "string", `i18n key "${namespace}.${key}" is not a string`);
    return params !== undefined ? interpolate(value, params) : value;
  }

  function tList<N extends keyof Base & string>(
    namespace: N,
    key: LocaleListKey<Base[N]>,
    params?: LocaleParams,
  ): string[] {
    const value = lookup(namespace, key);
    assert(Array.isArray(value), `i18n key "${namespace}.${key}" is not a string list`);
    return params !== undefined ? value.map((line) => interpolate(line, params)) : [...value];
  }

  function getLocale() {
    return current;
  }

  function setLocale(locale: Code) {
    assert(locale in locales, `Unknown locale "${locale}"`);
    if (locale === current) return;
    current = locale;
    onChange.emit(locale);
  }

  return { t, tList, getLocale, setLocale, onChange };
}
