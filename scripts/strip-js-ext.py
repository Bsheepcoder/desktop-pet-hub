"""一次性工具：去掉 TS 相对导入里的 .js 后缀（改为 CommonJS 后不需要）。"""

import pathlib
import re

roots = ["packages/core/src", "apps/desktop/src"]
pattern = re.compile(r'(from\s+"\.{1,2}/[^"]+?)\.js"')

count = 0
for root in roots:
    for path in pathlib.Path(root).rglob("*.ts"):
        text = path.read_text(encoding="utf-8")
        new = pattern.sub(r'\1"', text)
        if new != text:
            path.write_text(new, encoding="utf-8")
            count += 1

print("rewritten", count)
