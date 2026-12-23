# Malinkang Trip Map

独立的旅程地图站点，第一版用本地 JSON 数据实现地图总览、年份筛选、旅程详情抽屉和路线回放。

## 开发

```sh
npm install
npm run dev
```

## 构建

```sh
npm run build
```

生产构建输出在 `dist/`，可以直接部署到 Cloudflare Pages。项目配置在 `wrangler.toml`，部署后把自定义域名指向 `trip.malinkang.com`。

## 数据

编辑 `src/data/trips.json`。每个旅程包括路线坐标和停留点，后续可以替换成 API 或从博客内容生成。

路线坐标使用 `[longitude, latitude]` 数组，停留点额外记录日期、类型、描述和坐标。可选的 `articleUrl` 字段用于把旅程链接回博客文章。当前地图使用 MapLibre GL JS 和 OpenFreeMap 样式，远程底图不可用时会自动显示 SVG 兜底地图。

## 规划

- 第一阶段使用本地 JSON 和 SVG 地图，确保页面结构与交互先稳定。
- 第二阶段接入 Mapbox 或 MapLibre，替换静态地图背景和路线投影。
- 第三阶段增加照片、文章链接、旅程分享卡和真实数据导入。

## 借鉴说明

交互结构参考了 `hyoban.cc` 的公开 `trip-map` 项目。当前实现是面向本站数据模型的独立重写，没有复制对方的个人数据、照片或 API 配置。
