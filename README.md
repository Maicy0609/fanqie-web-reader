# web — 公网阅读前端（页面层）

Vanilla JS + [Beer CSS](https://github.com/beercss/beercss) 5.0.4
（MD3 / MD3 Expressive，MIT，vendored 于 `vendor/beercss/`，不走 CDN）。

## 现状

- 页面层已完成：首页（频道/榜单/推荐）、搜索、书籍详情、目录、
  阅读器（段评气泡 + 段评面板 + 阅读设置）、本地书架、历史、我的。
- 数据为本地示例数据；接 Worker 网关时只替换 `js/app.js` 的数据层，
  页面与组件不动。书评不做，短剧/漫画/听书为二期占位。
- 响应式三档：手机（≤600px，底部导航）/ 平板（601–992px，rail）/
  桌面（≥993px，展开侧栏）。段评与设置面板手机为底部抽屉、
  桌面为右侧面板。
- 书架/历史/进度/阅读设置存浏览器 localStorage，无账号体系。

## 本地预览

```bash
cd web && python3 -m http.server 8000
# 打开 http://127.0.0.1:8000/
```

## 约定

- 上游正文与评论一律按纯文本转义渲染，禁止未转义 `innerHTML`。
- 图标为内联 SVG；`--font-icon` 设为 "Material Symbols Subset"
  字体族，@font-face 在 vendored 的 beer.min.css 内、本地优先，
  字形文件 `material-symbols-subset.woff2` 已 vendored
  （Material Symbols，Apache-2.0）。注意 vendored CSS 的
  @font-face 带 jsDelivr 回退 URL，本地文件正常时不发 CDN 请求；
  上线时以 CSP `font-src 'self'` 兜底，杜绝回退外连。
- 自定义样式统一 `fq-` 前缀写在 `css/app.css`，不改 vendored 文件。
