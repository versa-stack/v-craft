import { CraftNode } from "../lib/craftNode";
import CraftCanvas from "./CraftCanvas.vue";
import CraftComponentRichText from "./CraftComponentRichText.vue";
import CraftComponentSimpleText from "./CraftComponentSimpleText.vue";
import CraftEditor from "./CraftEditor.vue";
import CraftEditorBlueprint from "./CraftEditorBlueprint.vue";
import CraftEditorBlueprintsList from "./CraftEditorBlueprintsList.vue";
import CraftEditorPanelBlueprints from "./CraftEditorPanelBlueprints.vue";
import CraftEditorPanelForm from "./CraftEditorPanelForm.vue";
import CraftEditorPanelLayers from "./CraftEditorPanelLayers.vue";
import CraftEditorPanelLayout from "./CraftEditorPanelLayout.vue";
import CraftEditorPanelNodeDataSourceSettings from "./CraftEditorPanelNodeDataSourceSettings.vue";
import CraftEditorPanelNodeLayer from "./CraftEditorPanelNodeLayer.vue";
import CraftEditorPanelNodeSettings from "./CraftEditorPanelNodeSettings.vue";
import CraftEditorPanelNodeSlotPropsSettings from "./CraftEditorPanelNodeSlotPropsSettings.vue";
import CraftEditorPanelSettings from "./CraftEditorPanelSettings.vue";
import CraftFrame from "./CraftFrame.vue";
import CraftNodeEditor from "./CraftNodeEditor.vue";
import CraftNodeViewer from "./CraftNodeViewer.vue";
import CraftRichTextViewer from "./CraftRichTextViewer.vue";
import { CraftRichTextEditor } from "./lazyRichTextEditor";
import CraftLinkedNode from "./CraftLinkedNode.vue";
import CraftIframe from "./CraftIframe.vue";
import CraftStaticRenderer from "./CraftStaticRenderer.vue";

import * as Utils from "./utils";

export {
  CraftCanvas,
  CraftComponentRichText,
  CraftComponentSimpleText,
  CraftEditor,
  CraftEditorBlueprint,
  CraftEditorBlueprintsList,
  CraftEditorPanelBlueprints,
  CraftEditorPanelForm,
  CraftEditorPanelLayers,
  CraftEditorPanelLayout,
  CraftEditorPanelNodeDataSourceSettings,
  CraftEditorPanelNodeLayer,
  CraftEditorPanelNodeSettings,
  CraftEditorPanelNodeSlotPropsSettings,
  CraftEditorPanelSettings,
  CraftFrame,
  CraftIframe,
  CraftLinkedNode,
  CraftNodeEditor,
  CraftNodeViewer,
  CraftRichTextEditor,
  CraftRichTextViewer,
  CraftStaticRenderer,
  Utils,
};

export type CraftDataListItem = {
  dataItem: any;
  dataIndex: number;
  childNode: CraftNode;
  childIndex: number;
  key: string;
};
