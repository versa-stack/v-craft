import { afterEach, expect, it, vi } from "vitest";
import { createApp, defineComponent, h, nextTick, type App, type Component } from "vue";
import * as components from "../../src/components";
import CraftFrame from "../../src/components/CraftFrame.vue";
import CraftStaticRenderer from "../../src/components/CraftStaticRenderer.vue";
import type { CraftNode } from "../../src/lib/craftNode";
import type { CraftNodeResolverMap } from "../../src/lib/CraftNodeResolver";
import { renderCraftNodesToVNodes } from "../../src/lib/renderCraftNodes";
import { defaultResolvers } from "../../src/resolvers/default";
import { freshStores } from "../helpers";

const run = "window.ran=1";
const url = `javascript:${run}`;
const pixel = "data:image/gif;base64,R0lGODlhAQABAIAAAP///wAAACH5BAEAAAAALAAAAAABAAEAAAICRAEAOw==";

// The components render an element through a CraftCanvas node,
// renderCraftNodesToVNodes through a node named after the element.
let canvas = true;

const node = (
  uuid: string,
  element: string,
  props: Record<string, unknown> = {},
  children: CraftNode[] = [],
  extra: Partial<CraftNode> = {},
): CraftNode => ({
  uuid,
  componentName: canvas ? "CraftCanvas" : element,
  props: canvas ? { componentName: element, ...props } : props,
  slots: { default: children },
  ...extra,
});

/** A component of the site: what it declares it keeps receiving. */
const SiteCard = defineComponent({
  name: "SiteCard",
  props: {
    href: { type: String, default: "" },
    onLabel: { type: String, default: "" },
    innerHTML: { type: String, default: "" },
  },
  setup: (props) => () => h("div", { class: "card", "data-got": [props.href, props.onLabel, props.innerHTML].join("|") }),
});
const resolverMap = {
  ...defaultResolvers,
  SiteCard: { componentName: "SiteCard", component: SiteCard, props: ["href", "onLabel", "innerHTML"] },
} as unknown as CraftNodeResolverMap;

const item = { href: `\t ${url}`, innerHTML: `<img src=x onerror="${run}">`, title: "mapped" };
const fromData = { slotsPropsPropsMap: { data: { href: "$.href", innerHTML: "$.innerHTML", title: "$.title" } } };

const tree = (): CraftNode[] => [
  node("html", "div", { innerHTML: `<img src=x onerror="${run}">` }),
  node("outer", "div", { OuterHTML: `<img src=x onerror="${run}">` }),
  node("text", "div", { textContent: "replaced" }),
  node("prefix", "div", { ".innerHTML": `<img src=x onerror="${run}">`, "^onclick": run }),
  node("events", "button", { onclick: run, ONFOCUS: run, onClickCapture: run, title: "kept" }),
  node("img", "img", { src: "/missing.png", onerror: run }),
  node("js", "a", { href: ` \u0001JavaScript:${run}` }),
  node("protocol", "a", { href: "mailto:a@example.com", protocol: "javascript:" }),
  node("srcdoc", "iframe", { SrcDoc: `<script>parent.ran=1</script>` }),
  node("frame", "iframe", { src: url }),
  node("object", "object", { data: `data:text/html,<script>parent.ran=1</script>` }),
  node("form", "form", { action: url }, [node("submit", "button", { formaction: url })]),
  node("svg", "svg", {}, [
    node("xlink", "a", { "xlink:href": url }),
    node("animate", "animate", { attributeName: "href", values: `#a;${url}` }),
  ]),
  node("script", "script", { src: "data:text/javascript,parent.ran=1" }),
  node("ok", "a", { href: "/relative?a=b:c", title: "kept" }),
  node("https", "a", { href: "HTTPS://example.com" }),
  node("tel", "a", { href: "tel:+4930" }),
  node("inline", "img", { src: pixel, title: "inline" }),
  node("poster", "video", { poster: pixel }),
  { uuid: "card", componentName: "SiteCard", props: { href: "app:open", onLabel: "On", innerHTML: "<b>" }, slots: {} },
  node("list", "div", {}, [node("mapped", "a", {}, [], fromData)]),
];
const data = { list: { type: "single" as const, item } };

let app: App | undefined;
let host: HTMLElement | undefined;
afterEach(() => {
  app?.unmount();
  host?.remove();
  delete (window as { ran?: number }).ran;
});

const newHost = async (inIframe: boolean) => {
  host = document.body.appendChild(document.createElement(inIframe ? "iframe" : "div"));
  if (!inIframe) return host;
  await nextTick();
  return (host as HTMLIFrameElement).contentDocument!.body;
};

const mount = (root: Component, target: Element, provide: Record<string | symbol, unknown>) => {
  app = createApp(root);
  for (const [name, component] of Object.entries({ ...components, SiteCard })) app.component(name, component as Component);
  for (const key of Reflect.ownKeys(provide)) app.provide(key as symbol, provide[key as string]);
  app.mount(target);
};

const renderers = {
  "static renderer": (target: Element) => {
    mount({ render: () => h(CraftStaticRenderer, { nodes: tree(), resolverMap, nodeDataMap: data }) }, target, freshStores().provide);
  },
  viewer: (target: Element, inIframe: boolean) => frame(target, inIframe, false),
  editor: (target: Element, inIframe: boolean) => frame(target, inIframe, true),
  renderCraftNodesToVNodes: (target: Element) => {
    mount(
      { render: () => h("div", renderCraftNodesToVNodes(tree(), { resolverMap, nodeDataMap: data })) },
      target,
      {},
    );
  },
};

function frame(target: Element, inIframe: boolean, editing: boolean) {
  const { editor, provide } = freshStores();
  if (editing) editor.enable();
  editor.setNodes(tree());
  editor.nodeDataMap.list = data.list;
  mount({ render: () => h(CraftFrame, { resolverMap, viewOnly: !editing, ...(inIframe ? { iframe: {} } : {}) }) }, target, provide);
}

const cases = Object.keys(renderers).flatMap((name) => [false, true].map((inIframe) => ({ name, inIframe, frame: inIframe ? "iframe" : "inline" })));

it.each(cases)("binds only props an element may take: $name, $frame", async ({ name, inIframe }) => {
  // CraftFrame makes its own iframe; the other renderers are mounted into one.
  canvas = name !== "renderCraftNodesToVNodes";
  const ownFrame = name === "viewer" || name === "editor";
  const target = await newHost(inIframe && !ownFrame);
  renderers[name as keyof typeof renderers](target, inIframe);

  const page = () => (inIframe ? (document.querySelector("iframe") as HTMLIFrameElement).contentDocument! : document);
  await vi.waitFor(() => expect(page().querySelector('.card')).toBeTruthy());
  await vi.waitFor(() => expect(page().querySelector('[title="mapped"]')).toBeTruthy());
  const root = page().body;
  for (const el of root.querySelectorAll<HTMLElement>("button, a, form, input")) {
    el.dispatchEvent(new (el.ownerDocument.defaultView!.MouseEvent)("click", { bubbles: true, cancelable: false }));
    el.focus();
  }
  await new Promise((resolve) => setTimeout(resolve, 500));

  expect((window as { ran?: number }).ran, "the page stays untouched").toBeUndefined();
  expect((page().defaultView as { ran?: number }).ran, "the frame stays untouched").toBeUndefined();
  const refused: string[] = [];
  for (const el of root.querySelectorAll("*")) {
    for (const { name: attribute, value } of el.attributes) {
      if (/^on|^srcdoc$/i.test(attribute) || /(javascript|data):/i.test(value.replace(/[^\u0021-\uffff]/g, ""))) {
        if (attribute !== "data-got" && value !== pixel) refused.push(`${el.tagName} ${attribute}`);
      }
    }
    if (el.tagName === "A" && (el as HTMLAnchorElement).protocol === "javascript:") refused.push("A protocol");
  }
  expect(refused).toEqual([]);
  expect(root.querySelector("script, img[src=x]")).toBeNull();
  expect(root.textContent).not.toContain("replaced");

  expect(root.querySelector('a[href="/relative?a=b:c"][title="kept"]')).toBeTruthy();
  expect(root.querySelector('a[href="HTTPS://example.com"]')).toBeTruthy();
  expect(root.querySelector('a[href="tel:+4930"]')).toBeTruthy();
  expect(root.querySelector("button[title=kept]")).toBeTruthy();
  await vi.waitFor(() => expect(root.querySelector<HTMLImageElement>("img[title=inline]")!.naturalWidth).toBe(1));
  expect(root.querySelector("video")!.getAttribute("poster")).toBe(pixel);
  expect(root.querySelector(".card")!.getAttribute("data-got")).toBe("app:open|On|");
});

it.each(["static renderer", "viewer", "editor", "renderCraftNodesToVNodes"])("keeps the handlers of interactions: %s", async (name) => {
  const dispatch = vi.fn();
  canvas = name !== "renderCraftNodesToVNodes";
  // The components take an event name, renderCraftNodesToVNodes a prop name.
  const on = name === "renderCraftNodesToVNodes" ? "onClick" : "click";
  const nodes = [node("act", "button", {}, [], { interactions: [{ on }] })];
  const { editor, provide } = freshStores();
  const target = await newHost(false);
  if (name === "static renderer") {
    mount({ render: () => h(CraftStaticRenderer, { nodes, resolverMap, eventsContext: { dispatch } }) }, target, provide);
  } else if (name === "renderCraftNodesToVNodes") {
    mount({ render: () => h("div", renderCraftNodesToVNodes(nodes, { resolverMap, eventsContext: { dispatch } })) }, target, {});
  } else {
    if (name === "editor") editor.enable();
    editor.setNodes(nodes);
    editor.eventsContext = { dispatch };
    mount({ render: () => h(CraftFrame, { resolverMap, viewOnly: name !== "editor" }) }, target, provide);
  }
  await vi.waitFor(() => expect(target.querySelector("button")).toBeTruthy());
  target.querySelector("button")!.click();
  // An enabled editor swallows interactions: the click selects, nothing fires.
  if (name === "editor") {
    expect(dispatch).not.toHaveBeenCalled();
  } else {
    expect(dispatch).toHaveBeenCalled();
  }
});

// Element names are allowed by form, so a prefixed or unusual one is left out too.
const names = (): CraftNode[] => {
  const child = (uuid: string) => node(uuid, "span", { title: "child" });
  const nameless = (uuid: string, name: unknown) => node(uuid, name as string, {}, [child(`${uuid}-child`)]);
  const mapped = { slotsPropsPropsMap: { data: { componentName: "$.tag", content: "$.code" } } };
  return [
    node("svg", "svg", {}, [
      { uuid: "text", componentName: "CraftComponentSimpleText", props: { componentName: "x:script", content: run }, slots: {} },
      node("href", "x:script", { href: "/missing.js" }),
      node("xlink", "svg:script", { "xlink:href": "https://example.invalid/missing.js" }),
      node("upper", "a:SCRIPT", { href: "/missing.js" }),
      node("list", "g", {}, [
        { uuid: "data", componentName: "CraftComponentSimpleText", props: {}, slots: {}, ...mapped },
      ]),
    ]),
    ...["base", "meta", "link", "style", "Script", "a b", "1a"].map((name, i) => nameless(`refused${i}`, name)),
    nameless("null", null),
    nameless("missing", undefined),
    nameless("object", { name: "SiteCard" }),
    nameless("array", ["SiteCard"]),
    nameless("number", 1),
    nameless("boolean", true),
    { uuid: "nulltext", componentName: "CraftComponentSimpleText", props: { componentName: null, content: "x" }, slots: {} },
    node("text", "a", { innerText: "replaced", text: "replaced", title: "kept" }),
  ];
};
const nameData = { list: { type: "single" as const, item: { tag: "x:script", code: run } } };
const linked = (): CraftNode => ({ ...node("linked", "div"), link: { page: "p", node: "n" } });

it.each(cases)("creates only allowed elements: $name, $frame", async ({ name, inIframe }) => {
  canvas = name !== "renderCraftNodesToVNodes";
  const framed = name === "viewer" || name === "editor";
  const target = await newHost(inIframe && !framed);
  const errors: unknown[] = [];
  const failed = vi.spyOn(console, "error").mockImplementation((...args) => errors.push(args));
  if (framed) {
    const { editor, provide } = freshStores();
    if (name === "editor") editor.enable();
    editor.setNodes([...names(), linked()]);
    editor.nodeDataMap.list = nameData.list;
    editor.linkedTrees.linked = node("tree", "svg", {}, [node("inside", "x:script", { href: "/missing.js" })]);
    mount({ render: () => h(CraftFrame, { resolverMap, viewOnly: name !== "editor", ...(inIframe ? { iframe: {} } : {}) }) }, target, provide);
  } else if (name === "static renderer") {
    mount({ render: () => h(CraftStaticRenderer, { nodes: names(), resolverMap, nodeDataMap: nameData }) }, target, freshStores().provide);
  } else {
    mount({ render: () => h("div", renderCraftNodesToVNodes(names(), { resolverMap, nodeDataMap: nameData })) }, target, {});
  }
  const page = () => (inIframe ? document.querySelector("iframe")!.contentDocument! : document);
  // Each of the thirteen refused names above keeps its child.
  await vi.waitFor(() => expect(page().querySelectorAll('[title="child"]')).toHaveLength(13));
  await new Promise((resolve) => setTimeout(resolve, 300));
  failed.mockRestore();

  expect((window as { ran?: number }).ran, "the page stays untouched").toBeUndefined();
  expect((page().defaultView as { ran?: number }).ran, "the frame stays untouched").toBeUndefined();
  const created = [...page().body.querySelectorAll("*")].map((el) => el.localName.toLowerCase());
  expect(page().querySelector(".card")).toBeNull();
  expect(created.filter((tag) => ["script", "base", "meta", "link", "style"].includes(tag) || tag.includes(":"))).toEqual([]);
  expect(page().body.textContent).not.toContain("replaced");
  expect(errors).toEqual([]);
});
