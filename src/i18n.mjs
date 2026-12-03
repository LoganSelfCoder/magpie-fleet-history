// Page strings. The language follows magpie's (handed over by page/boot.js as
// "?lang=…") unless the "language" option pins one.

export const LANGS = ["en", "zh", "zh-TW"];

/** Map a magpie / browser language tag to one of LANGS ("" when unknown). */
export function pickLang(raw) {
  const s = String(raw || "").trim().toLowerCase().replace(/_/g, "-");
  if (!s) return "";
  if (/^zh-(tw|hk|mo|hant)/.test(s)) return "zh-TW";
  if (/^zh/.test(s)) return "zh";
  if (/^en/.test(s)) return "en";
  return "";
}

const en = {
  title: "Fleet Usage History",
  "range.today": "Today", "range.24h": "24 h", "range.7d": "7 days", "range.30d": "30 days",
  "range.90d": "90 days", "range.1y": "1 year", "range.all": "All", "range.custom": "Custom",
  from: "From", to: "To", apply: "Apply",
  allMachines: "All machines",
  syncing: "Syncing…", synced: "Synced {ago}", sync: "Sync", syncTitle: "Sync now",
  settings: "Settings", settingsTitle: "Change this machine's role, repo, name and language",
  model: "Model", clear: "Clear",
  firstSync: "First sync is running; reload in a minute.",
  lastProblem: "Last sync problem: {e}",
  staleNote: "No report for over {h} h: {list}",
  cost: "Cost", listPrice: "list price", tokens: "Tokens", inOut: "in {i} · out {o}",
  cacheRead: "Cache read", hitRate: "{p}% hit rate", write: "write {w}",
  calls: "Calls", machinesN: "{n} machines", machines1: "1 machine",
  colleaguesN: "{n} colleagues", colleagues1: "1 colleague",
  perDay: "Cost per day", perHour: "Cost per hour", noCalls: "No calls in this range.", callsN: "{n} calls",
  machines: "Machines", reporting: "reporting", syncOnly: "sync only", stale: "stale",
  viaGateway: "via gateway", viaGatewayTip: "Seen only as a forwarded call through a gateway",
  syncOnlyTip: "Only the last ~90 days arrive through magpie sync until this machine runs the reporter",
  thMachine: "Machine", thId: "ID", thCalls: "Calls", thTokens: "Tokens", thCost: "Cost",
  thFirst: "First call", thLast: "Last call", thReport: "Last report", noData: "No data yet.",
  colleaguesH: "Colleagues", colleaguesSub: "Calls other people sent through this gateway · {c}", clientHost: "Client host",
  byModel: "By model", byProvider: "By provider", provider: "Provider", none: "(none)",
  foot: "{raw} raw rows (archive {a} · local feed {f} · forwarded copies {v}) → {calls} distinct calls · days in {tz} · magpie-fleet-history {ver}",
  hostTz: "host time zone",
  justNow: "just now", minAgo: "{n} min ago", hAgo: "{n} h ago", dAgo: "{n} d ago",
  repTitle: "Fleet Usage History · reporter",
  repIntro: "This machine sends its usage to the archive repo. To see every machine's usage here, open Settings and tick “Show every machine's usage here”.",
  repMachine: "Machine", repRows: "Rows kept", repRowsVal: "{rows} over {days} days, first {first}",
  repDirty: "Days waiting to push", repLastPush: "Last push", repRole: "Role", repRoleVal: "{role} since {since}",
  repRepo: "Repo", repRepoNone: "not set (local only)", repToken: "GitHub token", found: "found", missing: "missing",
  tokenHow: "write {json} to {file}, then {again}", checkAgain: "check again",
  lastProblemRep: "Last problem: {e}", pageFailed: "Page failed: {e}",
  setWhy: "magpie on Windows doesn't let a plugin's page open the settings screen directly. To get there:",
  setStep1: "Press ↻ (Reload) at the top right of magpie's window, or click Fleet Usage History in the sidebar.",
  setStep2: "On the “Opening Fleet Usage History…” screen, press ⚙ Settings. It stays up for 2 seconds.",
  setAlt: "The same options can also be edited on magpie's Plugins page.",
  setBack: "Back",
};

const zh = {
  title: "多机长期用量",
  "range.today": "今天", "range.24h": "24 小时", "range.7d": "7 天", "range.30d": "30 天",
  "range.90d": "90 天", "range.1y": "1 年", "range.all": "全部", "range.custom": "自定义",
  from: "开始", to: "结束", apply: "应用",
  allMachines: "全部电脑",
  syncing: "同步中…", synced: "{ago}同步", sync: "同步", syncTitle: "立即同步",
  settings: "设置", settingsTitle: "修改本机的角色、仓库、名称和语言",
  model: "模型", clear: "清除",
  firstSync: "首次同步进行中，请一分钟后刷新。",
  lastProblem: "上次同步出错：{e}",
  staleNote: "超过 {h} 小时没有上报：{list}",
  cost: "费用", listPrice: "按标价", tokens: "Token", inOut: "输入 {i} · 输出 {o}",
  cacheRead: "缓存读取", hitRate: "命中率 {p}%", write: "写入 {w}",
  calls: "调用次数", machinesN: "{n} 台电脑", machines1: "1 台电脑",
  colleaguesN: "{n} 位同事", colleagues1: "1 位同事",
  perDay: "每日费用", perHour: "每小时费用", noCalls: "此范围内没有调用。", callsN: "{n} 次调用",
  machines: "电脑", reporting: "上报中", syncOnly: "仅同步", stale: "超时未报",
  viaGateway: "经网关", viaGatewayTip: "只在网关转发的调用里出现过",
  syncOnlyTip: "这台电脑运行上传端之前，只能经 magpie 同步看到最近约 90 天",
  thMachine: "电脑", thId: "ID", thCalls: "调用", thTokens: "Token", thCost: "费用",
  thFirst: "首次调用", thLast: "最近调用", thReport: "最近上报", noData: "暂无数据。",
  colleaguesH: "同事", colleaguesSub: "其他人经此网关发出的调用 · {c}", clientHost: "客户端主机",
  byModel: "按模型", byProvider: "按供应商", provider: "供应商", none: "（无）",
  foot: "原始 {raw} 行（归档 {a} · 本机 {f} · 转发副本 {v}）→ 去重后 {calls} 次调用 · 按 {tz} 划分日期 · magpie-fleet-history {ver}",
  hostTz: "本机时区",
  justNow: "刚刚", minAgo: "{n} 分钟前", hAgo: "{n} 小时前", dAgo: "{n} 天前",
  repTitle: "多机长期用量 · 上传端",
  repIntro: "本机把用量上传到归档仓库。想在本机查看全部电脑的用量，点「设置」，勾选「在本机查看全部电脑的用量」。",
  repMachine: "电脑", repRows: "已保存", repRowsVal: "{rows} 行，共 {days} 天，最早 {first}",
  repDirty: "待推送天数", repLastPush: "最近推送", repRole: "角色", repRoleVal: "{role}，自 {since}",
  repRepo: "仓库", repRepoNone: "未设置（仅本地）", repToken: "GitHub 令牌", found: "已找到", missing: "缺失",
  tokenHow: "把 {json} 写进 {file}，然后{again}", checkAgain: "重新检测",
  lastProblemRep: "上次出错：{e}", pageFailed: "页面出错：{e}",
  setWhy: "Windows 版 magpie 不允许插件页面直接打开设置页。这样进入设置：",
  setStep1: "点 magpie 窗口右上角的 ↻（刷新），或者点左侧栏的「多机长期用量」。",
  setStep2: "在「正在打开多机长期用量…」画面上点「⚙ 设置」。这个画面会停留 2 秒。",
  setAlt: "这些选项也可以在 magpie 的「插件」页里直接修改。",
  setBack: "返回",
};

const zhTW = {
  ...zh,
  title: "多機長期用量",
  "range.24h": "24 小時", "range.custom": "自訂",
  from: "開始", to: "結束", apply: "套用",
  allMachines: "全部電腦",
  syncing: "同步中…", sync: "同步", syncTitle: "立即同步",
  settings: "設定", settingsTitle: "修改本機的角色、儲存庫、名稱和語言",
  clear: "清除",
  firstSync: "首次同步進行中，請一分鐘後重新整理。",
  lastProblem: "上次同步出錯：{e}",
  staleNote: "超過 {h} 小時沒有上報：{list}",
  cost: "費用", listPrice: "按標價", inOut: "輸入 {i} · 輸出 {o}",
  cacheRead: "快取讀取", hitRate: "命中率 {p}%", write: "寫入 {w}",
  calls: "呼叫次數", machinesN: "{n} 台電腦", machines1: "1 台電腦",
  colleaguesN: "{n} 位同事", colleagues1: "1 位同事",
  perDay: "每日費用", perHour: "每小時費用", noCalls: "此範圍內沒有呼叫。", callsN: "{n} 次呼叫",
  machines: "電腦", reporting: "上報中", syncOnly: "僅同步", stale: "逾時未報",
  viaGateway: "經閘道", viaGatewayTip: "只在閘道轉發的呼叫裡出現過",
  syncOnlyTip: "這台電腦執行上傳端之前，只能經 magpie 同步看到最近約 90 天",
  thMachine: "電腦", thCalls: "呼叫", thCost: "費用",
  thFirst: "首次呼叫", thLast: "最近呼叫", thReport: "最近上報", noData: "暫無資料。",
  colleaguesSub: "其他人經此閘道發出的呼叫 · {c}", clientHost: "用戶端主機",
  byModel: "按模型", byProvider: "按供應商", provider: "供應商",
  foot: "原始 {raw} 列（歸檔 {a} · 本機 {f} · 轉發副本 {v}）→ 去重後 {calls} 次呼叫 · 按 {tz} 劃分日期 · magpie-fleet-history {ver}",
  hostTz: "本機時區",
  justNow: "剛剛", minAgo: "{n} 分鐘前", hAgo: "{n} 小時前", dAgo: "{n} 天前",
  repTitle: "多機長期用量 · 上傳端",
  repIntro: "本機把用量上傳到歸檔儲存庫。想在本機查看全部電腦的用量，點「設定」，勾選「在本機查看全部電腦的用量」。",
  repMachine: "電腦", repRows: "已儲存", repRowsVal: "{rows} 列，共 {days} 天，最早 {first}",
  repDirty: "待推送天數", repLastPush: "最近推送", repRole: "角色", repRoleVal: "{role}，自 {since}",
  repRepo: "儲存庫", repRepoNone: "未設定（僅本機）", repToken: "GitHub 權杖", found: "已找到", missing: "缺少",
  tokenHow: "把 {json} 寫進 {file}，然後{again}", checkAgain: "重新檢測",
  lastProblemRep: "上次出錯：{e}", pageFailed: "頁面出錯：{e}",
  setWhy: "Windows 版 magpie 不允許外掛頁面直接開啟設定頁。這樣進入設定：",
  setStep1: "點 magpie 視窗右上角的 ↻（重新整理），或者點左側欄的「多機長期用量」。",
  setStep2: "在「正在開啟多機長期用量…」畫面上點「⚙ 設定」。這個畫面會停留 2 秒。",
  setAlt: "這些選項也可以在 magpie 的「外掛」頁裡直接修改。",
  setBack: "返回",
};

Object.assign(en, {
  heatTitle: "Usage heatmap", heatSub: "Daily usage over the last {n} weeks", heatDayTip: "{t} tokens · {n} calls · {c}", "hm.tokens": "Token", "hm.calls": "Requests", "hm.cost": "Cost",
  "tab.overview": "Overview", "tab.requests": "Requests", "tab.sessions": "Sessions",
  allAgents: "All agents", allModels: "All models", agent: "Agent", statusAll: "All", statusFail: "Failed",
  searchPh: "Search model, provider, agent, session", go: "Search",
  heatH: "By hour", heatTip: "{d} {h}:00 · {n} calls · {c}", dow: "Mon,Tue,Wed,Thu,Fri,Sat,Sun", less: "less", more: "more",
  byAgent: "By agent", tokensH: "Tokens", requests: "Requests",
  reqSub: "{f} failed · {c} canceled", avgLatency: "Avg latency", ttftAvg: "first token {t}",
  thTime: "Time", thAgent: "Agent", thModel: "Model", thTok: "In / out / cache", thLatency: "Latency", thStatus: "Status",
  stOk: "ok", stLog: "session log", stCanceled: "canceled",
  prev: "‹ Newer", next: "Older ›", pageOf: "{a}–{b} of {n}",
  speedH: "Model speed", thSpeed: "Speed", thTtft: "First token", tps: "{n} tok/s",
  sessions: "Sessions", sessionsSub: "median {m} · p90 {p} tokens", callsPerSession: "{n} calls per session",
  sortTokens: "Tokens", sortCost: "Cost", sortCalls: "Calls", sortRecent: "Recent",
  thSession: "Session", noSessions: "No sessions in this range.", sessionsNote: "Calls grouped by the session id magpie logged; calls without one are left out.",
  noRequests: "No calls match.",
});
Object.assign(zh, {
  heatTitle: "用量热力图", heatSub: "最近 {n} 周的每日用量", heatDayTip: "{t} token · {n} 个请求 · {c}", "hm.tokens": "Token", "hm.calls": "请求", "hm.cost": "费用",
  "tab.overview": "概览", "tab.requests": "请求", "tab.sessions": "会话",
  allAgents: "全部 Agent", allModels: "全部模型", agent: "Agent", statusAll: "全部", statusFail: "失败",
  searchPh: "搜索模型、供应商、Agent、会话", go: "搜索",
  heatH: "按时段", heatTip: "{d} {h}:00 · {n} 次调用 · {c}", dow: "周一,周二,周三,周四,周五,周六,周日", less: "少", more: "多",
  byAgent: "按 Agent", tokensH: "Token", requests: "请求",
  reqSub: "{f} 次失败 · {c} 次已取消", avgLatency: "平均耗时", ttftAvg: "首字 {t}",
  thTime: "时间", thAgent: "Agent", thModel: "模型", thTok: "输入 / 输出 / 缓存", thLatency: "耗时", thStatus: "状态",
  stOk: "成功", stLog: "会话日志", stCanceled: "已取消",
  prev: "‹ 较新", next: "较早 ›", pageOf: "第 {a}–{b} 条，共 {n} 条",
  speedH: "模型速度", thSpeed: "速度", thTtft: "首字耗时", tps: "{n} token/秒",
  sessions: "会话数", sessionsSub: "中位 {m} · p90 {p} token", callsPerSession: "每会话 {n} 次调用",
  sortTokens: "Token", sortCost: "费用", sortCalls: "调用", sortRecent: "最近",
  thSession: "会话", noSessions: "这段时间没有会话。", sessionsNote: "按 magpie 记录的会话 id 归组；没有会话 id 的调用不计入。",
  noRequests: "没有符合条件的调用。",
});
Object.assign(zhTW, {
  heatTitle: "用量熱力圖", heatSub: "最近 {n} 週的每日用量", heatDayTip: "{t} token · {n} 個請求 · {c}", "hm.tokens": "Token", "hm.calls": "請求", "hm.cost": "費用",
  "tab.overview": "概覽", "tab.requests": "請求", "tab.sessions": "工作階段",
  allAgents: "全部 Agent", allModels: "全部模型", agent: "Agent", statusAll: "全部", statusFail: "失敗",
  searchPh: "搜尋模型、供應商、Agent、工作階段", go: "搜尋",
  heatH: "按時段", heatTip: "{d} {h}:00 · {n} 次呼叫 · {c}", dow: "週一,週二,週三,週四,週五,週六,週日", less: "少", more: "多",
  byAgent: "按 Agent", tokensH: "Token", requests: "請求",
  reqSub: "{f} 次失敗 · {c} 次已取消", avgLatency: "平均耗時", ttftAvg: "首字 {t}",
  thTime: "時間", thAgent: "Agent", thModel: "模型", thTok: "輸入 / 輸出 / 快取", thLatency: "耗時", thStatus: "狀態",
  stOk: "成功", stLog: "工作階段日誌", stCanceled: "已取消",
  prev: "‹ 較新", next: "較早 ›", pageOf: "第 {a}–{b} 筆，共 {n} 筆",
  speedH: "模型速度", thSpeed: "速度", thTtft: "首字耗時", tps: "{n} token/秒",
  sessions: "工作階段數", sessionsSub: "中位 {m} · p90 {p} token", callsPerSession: "每工作階段 {n} 次呼叫",
  sortTokens: "Token", sortCost: "費用", sortCalls: "呼叫", sortRecent: "最近",
  thSession: "工作階段", noSessions: "這段時間沒有工作階段。", sessionsNote: "按 magpie 記錄的工作階段 id 歸組；沒有 id 的呼叫不計入。",
  noRequests: "沒有符合條件的呼叫。",
});

const DICTS = { en, zh, "zh-TW": zhTW };

/**
 * A translator for lang. Templates are trusted constants; {name} is replaced by
 * vars[name] as given, so callers escape anything that is not already HTML-safe.
 */
export function translator(lang) {
  const d = DICTS[lang] || en;
  return (key, vars = {}) => String(d[key] ?? en[key] ?? key).replace(/\{(\w+)\}/g, (m, k) => (k in vars ? String(vars[k]) : m));
}
