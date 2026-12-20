// IndexNow 推送的纯函数：读站点地图、找出要推送的地址、判断线上是否已部署、组装请求。
// 联网和读写文件都在 scripts/indexnow.mjs。
export const ENDPOINT = "https://api.indexnow.org/indexnow";
// 协议规定 key 为 8–128 位字母、数字或连字符，放在网站根目录的 <key>.txt，内容就是 key 本身。
export const KEY_PATTERN = /^[A-Za-z0-9-]{8,128}$/;

// 站点地图 → Map(地址 → lastmod)；没有 lastmod 的记为空字符串。
export function parseSitemap(xml) {
  const urls = new Map();
  for (const [, body] of (xml || "").matchAll(/<url>([\s\S]*?)<\/url>/g)) {
    const loc = body.match(/<loc>\s*([^<]+?)\s*<\/loc>/)?.[1];
    if (loc) urls.set(loc, body.match(/<lastmod>\s*([^<]+?)\s*<\/lastmod>/)?.[1] || "");
  }
  return urls;
}

// 要推送的地址：新增的、lastmod 变了的，以及从站点地图删掉的（让搜索引擎重抓后发现 404）。
export function changedUrls(before, after) {
  const changed = [...after].filter(([loc, date]) => before.get(loc) !== date).map(([loc]) => loc);
  const removed = [...before.keys()].filter(loc => !after.has(loc));
  return {changed, removed, urls: [...changed, ...removed]};
}

// 线上站点地图已不同于推送前：变化的地址日期都已改掉、删掉的地址已不在，才算部署完成。
// 不要求和本次完全一致：连续两次合并时，线上可能已经是更新的版本；日期改早了也能判断。
export function isDeployed(liveXml, before, after) {
  const live = parseSitemap(liveXml);
  const {changed, removed} = changedUrls(before, after);
  return changed.every(loc => live.has(loc) && live.get(loc) !== before.get(loc)) && removed.every(loc => !live.has(loc));
}

export function requestBody(origin, key, urls) {
  if (!KEY_PATTERN.test(key)) throw new Error(`IndexNow key 格式不对：${key}`);
  const {host} = new URL(origin);
  const foreign = urls.filter(url => new URL(url).host !== host);
  if (foreign.length) throw new Error(`地址不属于 ${host}：${foreign.join("、")}`);
  if (urls.length > 10000) throw new Error("一次最多推送 10000 个地址");
  return {host, key, keyLocation: `${origin}/${key}.txt`, urlList: urls};
}

// 推送接口的返回码含义，按 IndexNow 协议说明。
export function describeStatus(status) {
  return {
    200: "已接收",
    202: "已接收，key 待验证",
    400: "请求格式错误",
    403: "key 无效：线上找不到 key 文件或内容不符",
    422: "地址不属于该域名，或 key 与协议要求不符",
    429: "请求过多，被限流",
  }[status] || `未知返回码 ${status}`;
}
