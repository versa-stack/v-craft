import type { Component } from "vue";
import CraftCanvas from "../components/CraftCanvas.vue";
import CraftComponentRichText from "../components/CraftComponentRichText.vue";
import CraftComponentSimpleText from "../components/CraftComponentSimpleText.vue";

// Getters: these modules may sit in an import cycle with the components.
export const defaultResolvers = {
  CraftComponentRichText: {
    componentName: "CraftComponentRichText",
    props: [
      "content", "translations", "locale", "fallbackLocale", "messages",
      "colorTokens", "fontFamilyTokens", "fontSizeTokens", "class", "style", "id",
    ],
    get component(): Component {
      return CraftComponentRichText;
    },
  },
  CraftComponentSimpleText: {
    componentName: "CraftComponentSimpleText",
    props: ["componentName", "content", "placeholder", "translations", "locale", "fallbackLocale", "class", "style", "id"],
    elementProps: ["componentName"],
    get component(): Component {
      return CraftComponentSimpleText;
    },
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
        $formkit: "select",
        label: "Type",
        name: "componentName",
        options: [
          "h1",
          "h2",
          "h3",
          "h4",
          "h5",
          "h6",
          "p",
          "span",
          "div",
          "blockquote",
        ],
      },
      {
        $formkit: "textarea",
        label: "Content",
        name: "content",
      },
      {
        $formkit: "text",
        label: "Class",
        name: "class",
      },
    ],
  },
  CraftCanvas: {
    componentName: "CraftCanvas",
    get component(): Component {
      return CraftCanvas;
    },
  },
};
