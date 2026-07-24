# 打包资源目录（build/）

electron-builder 的 `buildResources` 目录。放这里的图标会被自动用于各平台安装包。

## 应用图标

当前已提供 `build/icon.png`（1024×1024，深靛→紫渐变满幅 + 发光节点数据流），electron-builder 打包时会自动为各平台生成：

- macOS 生成 `.icns`
- Windows 生成 `.ico`
- Linux 生成多尺寸 png

替换图标：直接覆盖 `build/icon.png`（≥512×512，推荐 1024×1024）即可。未提供时回退到 Electron 默认图标（不影响打包成功）。

若已有矢量源图 `icon.svg`，可在 macOS 上用系统工具转出 PNG：

```bash
# 需要安装 librsvg：brew install librsvg
rsvg-convert -w 1024 -h 1024 build/icon.svg -o build/icon.png
```

或用任意设计工具导出 1024×1024 PNG 覆盖 `build/icon.png`。
