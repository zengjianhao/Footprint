# Footprint

由 Notion 驱动的个人黑曜石 3D 足迹地球，通过 GitHub Actions 自动同步并纯静态发布到 GitHub Pages（访问端零后端、零高德/谷歌地图 API 依赖）。

## 产品与数据流

- **唯一编辑入口在 Notion**：在 Notion `Map`（国家 + 城市）与 `POI`（地点名称 + 关联城市 + 标准 WGS-84 `坐标`）表里维护数据；新添加 POI 后由 AI 或手动填入 `lat, lng` 坐标即可，无需高德 / Google Maps API。
- **纯只读增量同步**：运行 `npm run sync`（或 GitHub Actions 每 30 分钟自动触发）时，脚本只读拉取 Notion 两张表，直接解析 `坐标` 列中的 WGS-84 经纬度，不会回写或覆盖 Notion。
- **无 POI 城市自动隐藏**：仅已拥有至少 1 个已定位 POI 的城市会在前端展示并点亮对应国家/行政区；计划中或尚无 POI 的城市不会提前显示。
- **自动点亮行政区划**：所有已定位 POI 通过球面包含计算自动点亮对应的世界国家、中国 370 个地级市、日本 47 个都道府县与美国 51 个州。

## 视图功能

- **AirTrace 同脉左侧 Passport 仪表盘**：左侧黑曜石质感护照卡汇总总足迹、城市、国家与矢量圆形国旗，支持一键导出高清 PNG 或收起侧栏看纯全屏地球；下方展示**中国（34 省）/ 日本（47 都道府县）**一级行政区收集进度与可展开点亮清单，并集成城市榜与按国家分组视图。
- **纯 3D 黑曜石足迹地球**：全缩放区间保持纯 `vertical-perspective` 球面投影，叠加立体球面光影、360° 冰蓝大气外晕、15° 球面经纬网与深空微星，支持左侧面板悬停高亮与点击飞跃。
- **极速本地 + 按需细节底图**：`zoom < 6` 100% 本地秒出零远端瓦片，内置全球 176 国中文名及中/美/日连续行政区边界；放大至 `zoom >= 6` 按需加载 OpenFreeMap 轻量细节底图并显示中心城区名，隐藏商业 POI 与杂乱路名。

## 本地开发与同步

```bash
npm install
cp .env.example .env.local   # 填入 NOTION_TOKEN（只读权限即可）
npm run sync                 # 从 Notion 只读同步，生成 public/data/footprints.json
npm run dev                  # 本地预览
npm run build                # 类型检查 + 打包
npm run lint                 # oxlint
```

## GitHub Pages 自动部署配置

推送到 `main`、**每 30 分钟定时检查**（仅当 Notion 足迹数据与线上相比发生变化时才触发构建部署），或在 GitHub Actions 页面点击 **Run workflow** 时都会自动同步并发布到 <https://zengjianhao.github.io/Footprint/>。

只需在 GitHub 仓库的 **Settings → Secrets and variables → Actions** 中配置一个 Secret：
- `NOTION_TOKEN`：Notion Internal Integration Token（开启 Read content 权限，并在 Notion 中连接到 `Map` 与 `POI` 两张表）

## 地理数据与许可

代码以 [MIT](LICENSE) 许可发布。`src/data/` 下的行政区划边界数据来自阿里云 DataV.GeoAtlas（中国市级）、国土地理院「地球地図日本」（日本都道府县）、us-atlas（美国州级）与 world-atlas（世界国家）；星图底图瓦片由 [OpenFreeMap](https://openfreemap.org) / © OpenStreetMap contributors 提供。
