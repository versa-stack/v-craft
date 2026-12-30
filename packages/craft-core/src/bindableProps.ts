/** Never bound: they parse markup, replace children or rewrite the scheme of a URL. */
const REFUSED = ["innerhtml", "outerhtml", "textcontent", "srcdoc", "protocol"];
/** `to`, `from`, `values` and `by` are what SVG animations write into a link. */
const URL_PROPS = ["href", "src", "action", "formaction", "xlink:href", "poster", "data", "to", "from", "values", "by"];

const isAllowedUrl = (url: string): boolean => {
  // Browsers skip spaces and control characters inside a scheme.
  const scheme = url.replace(/[^\u0021-\uffff]/g, "").match(/^([a-z][a-z0-9+.-]*):/i)?.[1];
  return !scheme || ["http", "https", "mailto", "tel"].includes(scheme.toLowerCase());
};

const elementMayTake = (prop: string, value: unknown): boolean => {
  const name = prop.toLowerCase();
  // `.` and `^` are Vue's prefixes to force a DOM property or an attribute.
  if (name.startsWith(".") || name.startsWith("^") || REFUSED.includes(name)) return false;
  // Stored content cannot hold a function, so a listener is the host's own.
  if (name.startsWith("on")) return typeof value === "function";
  if (!URL_PROPS.includes(name) || value == null) return true;
  if (typeof value === "number" || typeof value === "boolean") return true;
  if (typeof value !== "string") return false;
  return (name === "values" ? value.split(";") : [value]).every(isAllowedUrl);
};

/**
 * The stored and data-mapped props that may be bound. Every renderer passes its
 * props through here. A name a component `declares` is passed on as it is.
 */
export const bindableProps = (
  props: Record<string, unknown>,
  declares: (name: string) => boolean = () => false,
): Record<string, unknown> =>
  Object.fromEntries(
    // `__proto__` would turn into inherited props where objects are merged.
    Object.entries(props).filter(
      ([name, value]) => name !== "__proto__" && (declares(name) || elementMayTake(name, value)),
    ),
  );

/** The element to create for a stored name: never one that runs its content. */
export const bindableElement = (name: string): string => (name.toLowerCase() === "script" ? "div" : name);
