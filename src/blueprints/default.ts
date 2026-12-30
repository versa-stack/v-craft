export const defaultBlueprints = {
  metadata: {
    name: "default",
  },
  label: "Default",
  blueprints: {
    CraftComponentSimpleText: {
      label: "Text",
      componentName: "CraftComponentSimpleText",
      props: {
        content:
          "Lorem ipsum dolor sit amet, consectetur adipiscing elit. Aenean luctus arcu eu justo cursus faucibus. Phasellus non ex ac massa aliquet suscipit non eget odio. Aliquam eget laoreet ligula, at imperdiet tortor. Integer ut eros non velit rhoncus tincidunt. Mauris porta fringilla volutpat. Duis et nulla leo. Cras eu risus at nisl feugiat commodo vitae vel augue. Aenean at tempus velit. Duis eget convallis ipsum, eget suscipit felis. Quisque scelerisque euismod scelerisque.",
        componentName: "p",
      },
    },
    CraftComponentRichText: {
      label: "Rich text",
      componentName: "CraftComponentRichText",
      props: {
        content: {
          type: "doc",
          content: [{ type: "paragraph", content: [{ type: "text", text: "Double-click to edit rich text." }] }],
        },
      },
    },
  },
};
