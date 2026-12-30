/** Never bound: they parse markup, replace children or rewrite the scheme of a URL. */
const REFUSED = ["innerhtml", "outerhtml", "textcontent", "srcdoc", "protocol"];
/** `to`, `from`, `values` and `by` are what SVG animations write into a link. */
const URL_PROPS = ["href", "src", "action", "formaction", "xlink:href", "poster", "data", "to", "from", "values", "by"];

/** Where the browser only paints what the URL holds, so inline images and blobs run nothing. */
const PAINTED = ["img src", "video poster"];

const isAllowedUrl = (url: string, painted: boolean): boolean => {
  // Browsers skip spaces and control characters inside a scheme.
  const bare = url.replace(/[^\u0021-\uffff]/g, "");
  const scheme = bare.match(/^([a-z][a-z0-9+.-]*):/i)?.[1].toLowerCase();
  if (!scheme || ["http", "https", "mailto", "tel"].includes(scheme)) return true;
  return painted && (scheme === "blob" || /^data:image\/(png|jpeg|gif|webp|avif|svg\+xml)[;,]/i.test(bare));
};

/** The text an attribute would hold; a component reading `$attrs` still gets the value itself. */
const asText = (value: unknown): string | undefined => {
  try {
    return String(value);
  } catch {
    return undefined;
  }
};

const elementMayTake = (prop: string, value: unknown, element: string): boolean => {
  const name = prop.toLowerCase();
  // `.` and `^` are Vue's prefixes to force a DOM property or an attribute.
  if (name.startsWith(".") || name.startsWith("^") || REFUSED.includes(name)) return false;
  // Stored content cannot hold a function, so a listener is the host's own.
  if (name.startsWith("on")) return typeof value === "function";
  if (!URL_PROPS.includes(name) || value == null) return true;
  const text = asText(value);
  if (text === undefined) return false;
  const painted = PAINTED.includes(`${element.toLowerCase()} ${name}`);
  return (name === "values" ? text.split(";") : [text]).every((url) => isAllowedUrl(url, painted));
};

/**
 * The stored and data-mapped props that may be bound. Every renderer passes its
 * props through here. A name a component `declares` is passed on as it is. `element` is the element
 * that takes the rest, if known.
 */
export const bindableProps = (
  props: Record<string, unknown>,
  declares: (name: string) => boolean = () => false,
  element = "",
): Record<string, unknown> =>
  Object.fromEntries(
    // `__proto__` would turn into inherited props where objects are merged.
    Object.entries(props).filter(
      ([name, value]) => name !== "__proto__" && (declares(name) || elementMayTake(name, value, element)),
    ),
  );

/** The element to create for a stored name: never one that runs its content. */
export const bindableElement = (name: string): string => (name.toLowerCase() === "script" ? "div" : name);
