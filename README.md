# 旅游心愿地图 · Travel Wish Map

用照片拼出来的中国心愿地图：想去哪里，就让那里的照片填满那块版图。

**👉 在线预览（GitHub Pages）：<https://shangtianqiang.github.io/travel-wish-map/>**

> 首次访问或推送 main 分支后，GitHub Actions 会自动构建并部署，约 1–2 分钟后生效。

## 功能

- **首页**：用可以直接点的示例介绍地图、清单和统计；工作台地址为 `#map`、`#list`、`#stats`
- **照片拼图地图**：每个有心愿的省份用景点照片填满，去过的省份描黄边；放大到省内，照片按城市拼
- **心愿为主**：打开就看到想去的地方，点「我想去」加入，「我去过了」记录日期、感想和照片
- **自己选封面**：每个景点可以换一张做封面，也可以用自己拍的照片
- **逐省浏览**：点开省份看全部收录景点，共 76 个城市、687 个景点
- **清单**：想去、去过、各省进度
- **统计**：点阵地图点亮去过的城市，按年份、景点类型和省份统计；全国 370 个市、州、地区、盟及省直辖县市都能直接记下
- **搜索**：按省份、城市或景点名直达
- **海报**：把当前的照片地图保存成图片
- **纯本地数据**：记录保存在浏览器 IndexedDB，无需登录、无后端

## 技术栈

Vue 3.5 + TypeScript + Vite 6 + Pinia + Dexie（IndexedDB）。地图为自绘 SVG，采用 Albers 等积圆锥投影，不依赖地图服务。

景点照片来自 Wikimedia Commons，数据在构建时静态打包（`src/data/attraction-photos.json`），打开网页不会触发任何抓取任务。图片本身从 Wikimedia 加载，首次显示需要能访问该网站；被限流时自动排队重试，加载过的照片存进浏览器缓存，之后不再走网络。加载不出来时显示类别底色和省份轮廓，网络恢复后自动补上。

配错的照片记在 `src/data/photo-blocklist.json`，按景点 id 屏蔽，原始数据不变。

## 本地开发

```bash
npm install
npm run dev      # http://localhost:5173
```

## 构建与预览

```bash
npm run build    # 类型检查 + 产物输出到 dist/
npm run preview  # 本地预览构建产物
```

## 部署到 GitHub Pages

仓库已包含工作流 [`.github/workflows/deploy-pages.yml`](.github/workflows/deploy-pages.yml)：

1. 推送到 `main` 分支即自动构建并部署；
2. 在仓库 **Settings → Pages → Build and deployment → Source** 选择 **GitHub Actions**（仅首次需要）；
3. 部署完成后访问 `https://<你的用户名>.github.io/travel-wish-map/`。

`vite.config.ts` 中设置了 `base: './'`，产物使用相对路径，部署在任意子路径下均可正常加载；也可以把 `dist/` 托管到任何静态服务器。

## 目录结构

```
src/
├── components/      # 首页、照片地图、景点面板、省份面板、照片条、清单、统计、搜索、海报
├── data/            # 城市 / 景点 / 行政区边界 / 照片索引与屏蔽名单（静态数据）
├── stores/          # Pinia：打卡记录与封面（Dexie）、界面状态与拼图派生
└── utils/           # 地图投影、标签避让、照片、海报绘制
scripts/             # 行政区边界、点阵与照片数据的一次性生成脚本（照片脚本运行需显式开关）
```
