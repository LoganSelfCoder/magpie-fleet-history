<p align="center"><img src="page/card.svg" width="96" alt=""></p>

<h1 align="center">magpie-fleet-history</h1>

<p align="center">一个 <a href="https://usemagpie.ai">magpie</a> 插件：把每台机器的逐条用量<b>长期保存</b>下来，在一台机器上汇总查看。</p>

<p align="center">
  <a href="https://www.npmjs.com/package/magpie-fleet-history"><img alt="npm" src="https://img.shields.io/npm/v/magpie-fleet-history?style=flat-square"></a>
  <img alt="license MIT" src="https://img.shields.io/badge/license-MIT-green?style=flat-square">
  <img alt="magpie plugin" src="https://img.shields.io/badge/magpie-plugin-555?style=flat-square">
  <img alt="runtime Bun" src="https://img.shields.io/badge/runtime-Bun-f9f1e1?style=flat-square&logo=bun&logoColor=black">
  <br>
  <img alt="macOS" src="https://img.shields.io/badge/macOS-000?style=flat-square&logo=apple">
  <img alt="Windows" src="https://img.shields.io/badge/Windows-0078D4?style=flat-square">
  <img alt="Linux" src="https://img.shields.io/badge/Linux-FCC624?style=flat-square&logo=linux&logoColor=black">
  <img alt="Docker" src="https://img.shields.io/badge/Docker-2496ED?style=flat-square&logo=docker&logoColor=white">
</p>

<p align="center">
  <a href="#安装">安装</a> ·
  <a href="#令牌">令牌</a> ·
  <a href="#页面">页面</a> ·
  <a href="#去重">去重</a> ·
  <a href="#开发">开发</a> ·
  <a href="README.md">English</a> ·
  <b>简体中文</b>
</p>

## 为什么需要

magpie 自带的多机用量同步只保留约 90 天。每台机器本地其实有自己完整的用量记录，但没有地方把它们长期集中起来。这个插件就是做这件事的。

## 两种角色

- **reporter（上报端，每台机器装）**：读取本机自己的全部用量记录（`computer=this`，可以追溯到第一次调用），原样写进一个**私有** GitHub 仓库。每天一个文件：`archive/<机器id>/<年>/<日期>.jsonl`，另有一个 `meta.json`。第一次运行会补齐全部历史。
- **aggregator（汇总端，通常是你打开网页的那台服务器）**：从仓库导入有变化的文件，加上本机的同步数据，存进 SQLite，去重后在插件页面上展示。

一台机器可以设成 `"role": "both"`，两种角色都担任。

第一次在还没填仓库的机器上打开插件页面时，会出现设置页：勾选本机是否上传用量、是否在本机查看全部机器的统计（两项都勾即 `both`），再填仓库、本机名称、时区和语言（默认跟随 magpie，也可固定为 English / 简体中文 / 繁體中文）。统计页的时间范围有：今天（按 `timeZone` 从零点起，按小时出图）、24 小时、7 / 30 / 90 天、1 年、全部，以及自选起止日期的「自定义」。

页面和 magpie 自己的用量页一样分三个页签：**概览**（总量、费用图、最近 53 周的每日用量热力图（可切换 Token、请求、费用），按电脑、Agent、模型、供应商细分）、**请求**（同样的热力图，下面是每次调用，最新在前，含耗时、首字时间和状态；可按模型、供应商、Agent、会话搜索；附各模型速度）、**会话**（按会话 id 归组，可按 Token、费用、调用数或最近排序）。电脑、Agent、模型筛选对三个页签都生效，时间范围默认「今天」。鼠标悬停、点按或长按柱状图的柱子和热力图的格子，可以看到当天详情。页面在数据变化前会缓存，其他页签在后台预先生成，所以切换页签是即时的。手机上页签在最上方，时间范围收进下拉菜单，请求和会话以卡片显示。之后点页面上的 **Settings** 可以回到设置页，随时切换角色。每次切换都会写进日志，并记录在数据目录的 `role.json` 里。GitHub 令牌不在页面里填（选项以明文保存），放法见「令牌」一节。像下面这样手动填选项也照样可以。

## 去重

同一次调用最多会出现三份：发起机器自己的记录、magpie 同步过来的副本、转发网关记下的副本（带 `via`）。不同机器上的记录 id 不一样，所以按 `response_id` 去重；没有 `response_id` 的用 `rid`，两者都没有时用记录内容拼成的标识。转发副本算到发起机器名下。页面底部的 Diagnostics 一行会列出原始记录数和去重后的调用数。

## 安装

```sh
git clone <本仓库> magpie-fleet-history
magpie plugin add ./magpie-fleet-history
```

在 magpie 里填写插件选项（字段含义见英文 README）。上报端填 `"role": "reporter"`，汇总端填 `"aggregator"` 或 `"both"`。`repo` 填私有归档仓库 `owner/name`。

经 magpie 网关转发的调用带有客户端主机名。每台上报端会把本机主机名写进自己的 `meta.json`，汇总端据此自动把转发调用算到发起的那台机器名下，不用任何配置（和 `deviceName` 相同也能对上，`.local` 后缀会忽略）。仍然对不上的，可以在汇总端用 `hostAliases`（如 `{"客户端主机名": "Mac"}`）指定。对不上任何机器的主机名单独列在 **Colleagues（同事）** 一栏。

## 令牌

令牌**不写在选项里**。在 GitHub 建一个细粒度 PAT，只给归档仓库 *Contents 读写* 权限（只做汇总的机器给只读就够）。把它写进插件数据目录下的 `credentials.json`：

```json
{ "githubToken": "<令牌>" }
```

数据目录默认是 `~/.local/share/magpie-fleet-history`，Windows 上是 `%LOCALAPPDATA%\magpie-fleet-history`。可以用环境变量 `MAGPIE_FLEET_HISTORY_DATA_DIR` 或 `dataDir` 选项改掉。在 Linux/macOS 上记得 `chmod 600`。日志、报错和页面里出现的令牌都会被打码。

## 页面

插件页面跑在沙箱框架里，前面常常还有访问代理（例如 Cloudflare Access）。这种环境下页面内的 `fetch` 请求和 ES module 脚本都不可靠，所以：

- 启动页只用一个普通脚本，把框架跳转到插件自己的本机服务；
- 服务端直接生成完整页面，CSS 和 SVG 图表都写在页面里，筛选、切换都是普通链接，不靠脚本也能用；
- 页面只带一段很小的内嵌脚本（`src/nav.mjs`，页面安全策略按哈希放行，不发请求、不用存储、不碰浏览历史），只负责让切换更顺：换页后回到原来的滚动位置；等待新页面时内容先变成骨架卡片，magpie 的小喜鹊在上面跳。喜鹊跟随 magpie 自己的设置：关闭「加载时的喜鹊」或开启「减少动画」（以及系统的减少动画）就不出现。搜索框和日期表单也由它拼成链接提交，因为 Windows 版 magpie 的沙箱会丢掉真正的表单提交；
- 时间范围、机器筛选、模型筛选和"Sync now"都是带参数的普通链接。

页面内容：总量、每日费用图、每台机器一行（首次/最近调用、最近上报时间；超过 `staleHours` 没上报会标 `STALE`）、按模型和按供应商的明细、去重统计。

## 隐私

归档仓库里是原始用量记录（模型、token 数、费用、耗时、各种 id），**请务必保持私有**。仓库里的文件不会被删除。

## 开发

所有改动都通过 Pull Request 提交，规则见 [CONTRIBUTING.md](CONTRIBUTING.md)（英文）。安全问题请按 [SECURITY.md](SECURITY.md) 私下报告，不要公开发 issue。


```sh
bun test
```

没有 npm 依赖。测试用进程内模拟的用量接口和 GitHub 接口，不会访问网络。
