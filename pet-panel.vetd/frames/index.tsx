export const frame = { width: 900, height: 560, title: "面板" };

import { PanelBody } from "../components/PanelBody";

/**
 * 主面板。左栏的角色由外壳负责，这里只有右栏的字与控制。
 */
export default function PanelDark() {
	return <PanelBody />;
}
