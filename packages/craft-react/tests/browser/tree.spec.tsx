import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { page, userEvent } from "vitest/browser";
import {
  act,
  createElement,
  type ChangeEvent,
  type ComponentType,
  type ReactElement,
  type ReactNode,
} from "react";
import { createRoot, type Root } from "react-dom/client";
import type {
  CraftNode,
  CraftNodeEventsDispatch,
  CraftNodeEventsRuntime,
  CraftNodePropsContext,
} from "@versa-stack/craft-core";
import { CraftNodeTree } from "../../src/index";

beforeAll(() => {
  (
    globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }
  ).IS_REACT_ACT_ENVIRONMENT = true;
});

const mounted: { root: Root; host: HTMLElement }[] = [];

const mount = async (element: ReactElement): Promise<HTMLElement> => {
  const host = document.createElement("div");
  document.body.appendChild(host);
  const root = createRoot(host);
  await act(async () => {
    root.render(element);
  });
  mounted.push({ root, host });
  return host;
};

afterEach(async () => {
  for (const m of mounted.splice(0)) {
    await act(async () => {
      m.root.unmount();
    });
    m.host.remove();
  }
});

type Dispatch = {
  fn: ReturnType<typeof vi.fn>;
  eventsContext: { dispatch: CraftNodeEventsDispatch };
};

const dispatcher = (): Dispatch => {
  const fn = vi.fn();
  return {
    fn,
    eventsContext: {
      dispatch: (node, eventName, args, data, runtime) =>
        fn(node, eventName, args, data, runtime),
    },
  };
};

const eventNames = (d: Dispatch): string[] =>
  d.fn.mock.calls.map((c) => c[1] as string);

const node = (partial: Partial<CraftNode> & { uuid: string }): CraftNode => ({
  componentName: "div",
  props: {},
  slots: {},
  ...partial,
});

describe("declared events on DOM elements", () => {
  it("fires multi-word DOM events under their React prop names", async () => {
    const d = dispatcher();
    const tree = [
      node({
        uuid: "target",
        componentName: "button",
        props: { type: "button" },
        slots: {
          default: [
            node({
              uuid: "label",
              componentName: "PlainText",
              props: { content: "push" },
            }),
          ],
        },
        interactions: [
          { on: "keydown" },
          { on: "dblclick" },
          { on: "mouseenter" },
          { on: "pointerdown" },
          { on: "click" },
        ],
      }),
    ];
    const resolverMap = {
      button: { componentName: "button" },
      PlainText: {
        componentName: "PlainText",
        component: ((props: { content?: string }) =>
          createElement("span", null, props.content)) as ComponentType<{
          content?: string;
        }>,
      },
    };

    await mount(
      createElement(CraftNodeTree, {
        nodes: tree,
        resolverMap,
        eventsContext: d.eventsContext,
      }),
    );

    const button = page.getByRole("button", { name: "push" });
    await userEvent.hover(button);
    await userEvent.click(button);
    await userEvent.dblClick(button);
    await button.click();
    await userEvent.keyboard("a");

    const names = eventNames(d);
    for (const on of [
      "mouseenter",
      "pointerdown",
      "click",
      "dblclick",
      "keydown",
    ]) {
      expect(names, `missing ${on}`).toContain(on);
    }
  });
});

describe("form fields", () => {
  const PlainText = ((props: { content?: string; componentName?: string }) =>
    createElement(
      props.componentName || "span",
      null,
      props.content,
    )) as ComponentType<{ content?: string; componentName?: string }>;

  const ModelText: ComponentType<{
    modelValue?: string;
    name?: string;
    onUpdateModelValue?: (v: string) => void;
  }> = (props) =>
    createElement("input", {
      "data-model": props.name,
      value: props.modelValue ?? "",
      onChange: (e: ChangeEvent<HTMLInputElement>) =>
        props.onUpdateModelValue?.(e.target.value),
    });

  const ModelSelect: ComponentType<{
    modelValue?: string;
    name?: string;
    onUpdateModelValue?: (v: string) => void;
    onChange?: (...args: unknown[]) => void;
  }> = (props) =>
    createElement(
      "select",
      {
        "data-model": props.name,
        value: props.modelValue ?? "",
        // Emits update:modelValue first, then a change without a DOM target,
        // the way a wrapped select component does.
        onChange: (e: ChangeEvent<HTMLSelectElement>) => {
          props.onUpdateModelValue?.(e.target.value);
          props.onChange?.();
        },
      },
      createElement("option", { value: "a" }, "a"),
      createElement("option", { value: "b" }, "b"),
    );

  const tree = (): { nodes: CraftNode[]; d: Dispatch } => {
    const d = dispatcher();
    const nodes = [
      node({
        uuid: "form",
        componentName: "div",
        slots: {
          default: [
            node({
              uuid: "lit",
              componentName: "input",
              props: { name: "lit", value: "v0" },
              parentUuid: "form",
            }),
            node({
              uuid: "bound",
              componentName: "input",
              props: { name: "bound" },
              slotsPropsPropsMap: { scope: { value: "$.prefill" } },
              parentUuid: "form",
            }),
            node({
              uuid: "model",
              componentName: "ModelText",
              props: { name: "model", modelValue: "m0" },
              parentUuid: "form",
            }),
            node({
              uuid: "sel",
              componentName: "ModelSelect",
              props: { name: "sel" },
              parentUuid: "form",
              interactions: [{ on: "update:modelValue" }, { on: "change" }],
            }),
            node({
              uuid: "submit",
              componentName: "button",
              parentUuid: "form",
              props: { type: "button" },
              slots: {
                default: [
                  node({
                    uuid: "sublabel",
                    componentName: "PlainText",
                    props: { content: "go" },
                    parentUuid: "submit",
                  }),
                ],
              },
              interactions: [{ on: "click" }],
            }),
          ],
        },
      }),
    ];
    return { nodes, d };
  };

  const resolverMap = {
    div: { componentName: "div" },
    input: { componentName: "input" },
    button: { componentName: "button" },
    PlainText: { componentName: "PlainText", component: PlainText },
    ModelText: { componentName: "ModelText", component: ModelText },
    ModelSelect: { componentName: "ModelSelect", component: ModelSelect },
  };

  const mountForm = async (context: CraftNodePropsContext = {}) => {
    const { nodes, d } = tree();
    await mount(
      createElement(CraftNodeTree, {
        nodes,
        resolverMap,
        eventsContext: d.eventsContext,
        context,
      }),
    );
    return d;
  };

  const submitValues = async (d: Dispatch, scopeUuid = "form") => {
    await userEvent.click(page.getByRole("button", { name: "go" }));
    const call = d.fn.mock.calls.at(-1);
    const rt = call?.[4] as CraftNodeEventsRuntime;
    return rt.formValues?.(scopeUuid) || {};
  };

  it("reports a bound prefill before any typing", async () => {
    const d = await mountForm({ scope: { prefill: "b0" } });
    expect(await submitValues(d)).toMatchObject({ bound: "b0" });
  });

  it("keeps what a person types into a value-bound input", async () => {
    const d = await mountForm();
    const el = document.querySelector<HTMLInputElement>('input[name="lit"]')!;
    await userEvent.click(el);
    await userEvent.type(el, "XY");
    expect(el.value).toBe("v0XY");
    expect(await submitValues(d)).toMatchObject({ lit: "v0XY" });
  });

  it("keeps what a person types into a model-bound component", async () => {
    const d = await mountForm();
    const el = document.querySelector<HTMLInputElement>(
      'input[data-model="model"]',
    )!;
    await userEvent.click(el);
    await userEvent.type(el, "XY");
    expect(el.value).toBe("m0XY");
    expect(await submitValues(d)).toMatchObject({ model: "m0XY" });
  });

  it("ignores a change event that carries no DOM target", async () => {
    const d = await mountForm();
    const el = document.querySelector<HTMLSelectElement>(
      'select[data-model="sel"]',
    )!;
    await userEvent.selectOptions(el, "b");
    expect(el.value).toBe("b");
    expect(await submitValues(d)).toMatchObject({ sel: "b" });
  });
});

describe("scoped slot props", () => {
  it("feeds a component's slot props to buildChildContext", async () => {
    const List: ComponentType<{
      items?: { title: string }[];
      children?: (slotProps: Record<string, unknown>) => ReactNode;
    }> = (props) =>
      createElement(
        "ul",
        null,
        (props.items || []).map((item, index) =>
          createElement(
            "li",
            { key: index },
            props.children?.({ item, index }),
          ),
        ),
      );
    const Text: ComponentType<{ content?: string }> = (props) =>
      createElement("span", null, props.content);

    const nodes = [
      node({
        uuid: "list",
        componentName: "List",
        props: { items: [{ title: "One" }, { title: "Two" }] },
        slots: {
          default: [
            node({
              uuid: "row",
              componentName: "Text",
              slotsPropsPropsMap: { default: { content: "$.item.title" } },
            }),
          ],
        },
      }),
    ];
    const resolverMap = {
      List: {
        componentName: "List",
        component: List,
        slots: ["default"],
        slotsProps: { default: ["item", "index"] },
      },
      Text: { componentName: "Text", component: Text },
    };

    const host = await mount(
      createElement(CraftNodeTree, { nodes, resolverMap }),
    );
    expect(host.textContent).toContain("One");
    expect(host.textContent).toContain("Two");
  });
});

describe("intrinsic element props", () => {
  it("adds no props React warns about", async () => {
    const errors = vi.spyOn(console, "error").mockImplementation(() => {});
    try {
      await mount(
        createElement(CraftNodeTree, {
          nodes: [
            {
              uuid: "canvas",
              componentName: "CraftCanvas",
              props: { componentName: "main" },
              slots: {
                default: [
                  node({
                    uuid: "field",
                    componentName: "input",
                    props: { modelValue: "m0" },
                    interactions: [{ on: "update:modelValue" }],
                  }),
                ],
              },
            },
          ],
          resolverMap: {
            main: { componentName: "main" },
            input: { componentName: "input" },
          },
          eventsContext: dispatcher().eventsContext,
        }),
      );
      const warns = errors.mock.calls
        .map((c) => String(c[0]))
        .filter(
          (m) => m.includes("event handler") || m.includes("componentName"),
        );
      expect(warns).toEqual([]);
      expect(document.querySelector("main")).not.toBeNull();
    } finally {
      errors.mockRestore();
    }
  });
});
