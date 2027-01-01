/**
 * Reads a stored path from data: names, `[n]` (`[-1]` is the last item), `[*]`
 * and filters such as `[?(@.active)]` or `[?(@.name=='a' || @.name=='b')]`.
 * A filter compares with a fixed text or `true`. Nothing in a path is run, and
 * a path visits each value in the data at most once per segment.
 */
const MAX_LENGTH = 300;
const MAX_SEGMENTS = 32;

const REFUSED_NAMES = new Set(["__proto__", "constructor", "prototype"]);

// Parentheses stay out of names and texts.
const SEGMENT = /\.([^.[\]()'"]+)|\[(?:(-?\d+)|(\*)|'([^'()\]]+)'|"([^"()\]]+)"|\?\(([^()]+)\))\]/y;
const TERM = /^\s*@((?:\.[^\s.[\]()'"=|&!<>~+*/@]+)+)\s*(?:==\s*('[^'\\]*'|"[^"\\]*"|true)\s*)?$/;

type Term = { names: string[]; value?: string | true };
type Segment = { name: string } | { index: number } | { every: true } | { anyOf: Term[] };

const allowedName = (name: string): string => {
  if (REFUSED_NAMES.has(name)) throw new Error("Refused name in path.");
  return name;
};

const parseTerm = (text: string): Term => {
  const [, path, value] = TERM.exec(text) ?? [];
  if (!path) throw new Error("Unsupported filter in path.");
  const names = path.slice(1).split(".").map(allowedName);
  if (!value) return { names };
  return { names, value: value === "true" ? true : value.slice(1, -1) };
};

const parseSegment = (match: RegExpExecArray): Segment => {
  const [, plain, index, every, single, double, filter] = match;
  if (index) return { index: Number(index) };
  if (every) return { every: true };
  if (filter) return { anyOf: filter.split("||").map(parseTerm) };
  return { name: allowedName(plain ?? single ?? double ?? "") };
};

const parsePath = (path: unknown): Segment[] => {
  if (typeof path !== "string" || path.length > MAX_LENGTH) throw new Error("Unsupported path.");
  const text = path.trim().replace(/^\$(?=[.[]|$)/, "");
  const rooted = /^[.[]|^$/.test(text) ? text : `.${text}`;
  const segments: Segment[] = [];
  for (let at = 0; at < rooted.length; at = SEGMENT.lastIndex) {
    SEGMENT.lastIndex = at;
    const match = SEGMENT.exec(rooted);
    if (!match || segments.length === MAX_SEGMENTS) throw new Error("Unsupported path.");
    segments.push(parseSegment(match));
  }
  return segments;
};

const own = (value: unknown, name: string | number): unknown[] =>
  value != null && Object.hasOwn(value, name) ? [(value as Record<string, unknown>)[name]] : [];

const children = (value: unknown): unknown[] =>
  value !== null && typeof value === "object" ? Object.values(value) : [];

const holds = (item: unknown, { names, value }: Term): boolean => {
  const [found] = names.reduce<unknown[]>((at, name) => own(at[0], name), [item]);
  return value === undefined ? !!found : found === value;
};

const step = (value: unknown, segment: Segment): unknown[] => {
  if ("name" in segment) return own(value, segment.name);
  if ("every" in segment) return children(value);
  if ("anyOf" in segment)
    return children(value).filter((item) => segment.anyOf.some((term) => holds(item, term)));
  const { index } = segment;
  return own(value, index < 0 && Array.isArray(value) ? value.length + index : index);
};

const isList = (segment: Segment) => "every" in segment || "anyOf" in segment;

/** The path's segments, or undefined for a path {@link readPath} does not support. */
const segmentsOf = (path: unknown): Segment[] | undefined => {
  try {
    return parsePath(path);
  } catch {
    return undefined;
  }
};

/** True for a path {@link readPath} supports. */
export const isPath = (path: unknown): boolean => !!segmentsOf(path);

const matches = (segments: Segment[], data: unknown): unknown[] =>
  segments.reduce<unknown[]>(
    (values, segment) => values.flatMap((value) => step(value, segment)),
    [data],
  );

/**
 * The value `path` names in `data`, or the list of matches for a path with
 * `[*]` or a filter. Undefined when nothing matches or the path is unsupported.
 */
export const readPath = (path: unknown, data: unknown): unknown => {
  const segments = segmentsOf(path) ?? [];
  if (!segments.length) return path === "$" ? data : undefined;
  const found = matches(segments, data);
  return found.length && segments.some(isList) ? found : found[0];
};

/** Every value `path` names in `data`; none for a path {@link readPath} does not support. */
export const readMatches = (path: unknown, data: unknown): unknown[] => {
  const segments = segmentsOf(path);
  // Only `$` names the data itself: an empty path names nothing.
  return segments && (segments.length || path === "$") ? matches(segments, data) : [];
};

/** The first value `path` names in `data`. */
export const readFirst = (path: unknown, data: unknown): unknown => readMatches(path, data)[0];
