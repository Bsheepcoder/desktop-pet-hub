export const frame = { width: 900, height: 560, title: "面板 · 亮色" };

import { PanelBody } from "../components/PanelBody";

/**
 * 同一块界面，浅色主题。左栏的舞台也跟着换——外壳挂的是 `.light`，整棵树都换。
 */
export default function PanelLight() {
	return <PanelBody />;
}
