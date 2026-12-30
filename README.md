**1.0.2 · 宿主 API 3**

支持 Canary 和升级到 API 3 的 Stable。Stable 1228_01 仍为 API 1，无法安装此版本。最低宿主为 0.1.4 构建 1202_37，能力要求见 [plugin.json](plugin.json)。

Canary 频道需要 1202_37 或更新版本，插件 API 3。

# Tatsukini-Neon-Module-Groups

把不同模块划分进同一模块组、统一管理的 **NEON//SCOPE** 插件。

组内统一管理的是 **模块外观** 与 **位置与尺寸**；模块专属参数（各模块自己的旋钮）一律不碰。

## 安装

在 NEON//SCOPE 的 **设置 → 插件 → 从 GitHub 安装** 里填：

```
Tatsukini/Tatsukini-Neon-Module-Groups
```

装好后选中任意模块，属性检查器底部就会出现「模块组管理」面板。

- Canary 频道需要 NEON//SCOPE Canary API 3（1202_37 起）。
- 权限：`modules`（注册面板）与 `storage`（把组定义存在本机）。不联网。

## 用法

1. 选中一个模块 → 面板里点「新建组」。
2. 再分别选中要归组的模块，逐个点「加入当前模块」。
3. 选中一个「样板」模块，点「采集当前模块样式」——把它的透明度 / 窗口透明度 / 图表透明度 / 旋转 / 颜色 / 可见性，以及宽高记下来。
4. 之后随时可以点：
   - **统一外观**：把采集到的外观套到组内所有模块（位置不动）。
   - **统一尺寸**：把采集到的宽高套到组内所有模块。
   - **左对齐 / 顶对齐**：按组内最小坐标对齐。
   - **水平等距**：在首尾模块之间把组内模块等间距铺开（至少 3 个才有意义）。

组名可以重命名，成员可以单独移出，组也可以整个删掉。

## 数据存在哪

组定义存在 NEON//SCOPE 的插件私有存储里（本机，不进 `.NEON` 工程存档），key 是 `groups.v1`。卸载插件时会一并清掉。

也就是说：**组定义不随工程走**，换机器或换工程需要重新建组。这是刻意的——组是操作习惯，不是作品数据。

## 开发

```
plugin.json   插件清单
index.js      入口，activate(context) 里注册属性检查器面板
```

面板通过 `context.registerInspectorSection({ id, label, code, mount })` 注册，`mount(envelope)` 里：

- `envelope.container`：一个空 `<div>`，直接塞 DOM。
- `envelope.modules()`：模块快照数组。
- `envelope.selected()`：当前选中模块 id。
- `envelope.updateModule(id, patch)`：改外观与几何，只放行 `x` / `y` / `w` / `h` / `opacity` / `bgOpacity` / `chartOpacity` / `rotation` / `color` / `hidden`。
- `envelope.toast()` / `envelope.refresh()`。

## 许可

AGPL-3.0-or-later，与 NEON//SCOPE Canary 频道一致。
