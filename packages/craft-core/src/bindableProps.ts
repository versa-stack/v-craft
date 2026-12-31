/** Never bound: they parse markup, replace children or rewrite the scheme of a URL. */
const REFUSED = ["innerhtml", "outerhtml", "textcontent", "innertext", "srcdoc", "protocol"];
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
  // `text` replaces the content of elements such as `a`; a component may read it from `$attrs`.
  if (name === "text" && element) return false;
  // Stored content cannot hold a function, so a listener is the host's own.
  // Vue merges handlers a node carries twice into an array.
  if (name.startsWith("on"))
    return typeof value === "function" || (Array.isArray(value) && value.every((v) => typeof v === "function"));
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

/** Elements that run code, restyle the page or change where it leads. */
const REFUSED_ELEMENTS = ["script", "base", "meta", "link", "style"];

/**
 * A component name as stored content or mapped data gives it: only a string
 * names anything, and only the site's resolver or registry gives a component.
 */
export const storedName = (name: unknown): string => (typeof name === "string" ? name : "");

/** The element to create for a stored name, or null if the name may not become one. */
export const bindableElement = (name: unknown): string | null => {
  const text = storedName(name);
  return /^[a-z][a-z0-9-]*$/i.test(text) && !REFUSED_ELEMENTS.includes(text.toLowerCase()) ? text : null;
};
