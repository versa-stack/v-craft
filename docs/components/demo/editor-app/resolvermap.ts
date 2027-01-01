import {
  CraftNodeResolverMap,
  defaultResolvers,
} from "@versa-stack/v-craft";
import CraftContainerExample from "../../CraftContainerExample.vue";
import CraftContainerSingleSlot from "../../CraftContainerSingleSlot.vue";
import CraftListExample from "../../CraftListExample.vue";

const resolveHtmlElements = (elements: string[]) => {
  const mapped: Record<string, any> = {};

  elements.forEach((element) => {
    mapped[element] = {
      componentName: element,
      eventsSchema: {
        $el: "div",
        children: [
          {
            $formkit: "textarea",
            name: "click",
            label: "onClick",
          },
        ],
      },
      propsSchema: [
        {
          $formkit: "text",
          label: "CSS Class(es)",
          name: "class",
        },
      ],
    };
  });
  return mapped;
};

export const htmlResolvers = {
  ...resolveHtmlElements([
    "article",
    "aside",
    "details",
    "div",
    "figure",
    "footer",
    "header",
    "li",
    "main",
    "nav",
    "ol",
    "section",
    "ul",
  ]),
};

export const resolverMap: CraftNodeResolverMap = {
  ...defaultResolvers,
  ...htmlResolvers,
  
  CraftContainerExample: {
    componentName: "CraftContainerExample",
    component: CraftContainerExample,
    props: [],
    slots: ["header", "body"],
  },
  CraftContainerSingleSlot: {
    componentName: "CraftContainerSingleSlot",
    component: CraftContainerSingleSlot,
    props: [],
  },
  CraftListExample: {
    componentName: "CraftListExample",
    component: CraftListExample,
    props: [],
    slots: ["default"],
    slotsProps: {
      default: ["item", "index"],
    },
  },
};
