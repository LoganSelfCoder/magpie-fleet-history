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
};

const DICTS = { en, zh, "zh-TW": zhTW };

/**
 * A translator for lang. Templates are trusted constants; {name} is replaced by
 * vars[name] as given, so callers escape anything that is not already HTML-safe.
 */
export function translator(lang) {
  const d = DICTS[lang] || en;
  return (key, vars = {}) => String(d[key] ?? en[key] ?? key).replace(/\{(\w+)\}/g, (m, k) => (k in vars ? String(vars[k]) : m));
}
