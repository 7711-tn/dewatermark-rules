/* B站 wbi 签名
 * 依赖公共库：md5.js（SignerHost 会先注入）
 * 入参 ctx：{ nav: nav 接口原文, bvid, cid }
 * 返回：{ playUrl } 或 { error }
 *
 * 算法：img_key + sub_key 经固定表重排取前 32 位得 mixinKey，
 * 参数按 key 排序 + 过滤 !'()* + urlencode 拼成 query，
 * md5(query + mixinKey) 即 w_rid。B站换算法时只需替换本文件。
 */
function sign(ctx) {
  var nav = {};
  try {
    nav = JSON.parse(ctx.nav || "{}");
  } catch (e) {
    nav = {};
  }
  var wbi = (nav && nav.data && nav.data.wbi_img) || {};
  var imgKey = keyOf(wbi.img_url);
  var subKey = keyOf(wbi.sub_url);
  if (!imgKey || !subKey) {
    return { error: "B站没下发 wbi 密钥（nav 接口被限流），稍后重试" };
  }
  var mixinKey = mixinKeyOf(imgKey + subKey);

  var params = {
    bvid: ctx.bvid || "",
    cid: ctx.cid || "",
    qn: "80",
    fnval: "0",
    fnver: "0",
    fourk: "1",
    platform: "html5",
    high_quality: "1"
  };
  params.wts = String(Math.round(new Date().getTime() / 1000));

  var keys = [];
  for (var k in params) {
    if (Object.prototype.hasOwnProperty.call(params, k)) keys.push(k);
  }
  keys.sort();
  var parts = [];
  for (var i = 0; i < keys.length; i++) {
    parts.push(enc(keys[i]) + "=" + enc(params[keys[i]]));
  }
  var query = parts.join("&");
  var wRid = md5(query + mixinKey);

  return {
    playUrl: "https://api.bilibili.com/x/player/playurl?" + query + "&w_rid=" + wRid
  };
}

/* 从 https://i0.hdslb.com/bfs/wbi/xxxx.png 取 xxxx */
function keyOf(url) {
  if (!url) return "";
  var name = String(url).split("/").pop();
  var dot = name.indexOf(".");
  return dot > 0 ? name.substring(0, dot) : name;
}

/* img_key + sub_key 共 64 位，按固定表取前 32 位 */
function mixinKeyOf(orig) {
  var TAB = [
    46, 47, 18, 2, 53, 8, 23, 32, 15, 50, 10, 31, 58, 3, 45, 35,
    27, 43, 5, 49, 33, 9, 42, 19, 29, 28, 14, 39, 12, 38, 41, 13,
    37, 48, 7, 16, 24, 55, 40, 61, 26, 17, 0, 1, 60, 51, 30, 4,
    22, 25, 54, 21, 56, 59, 6, 63, 57, 62, 11, 36, 20, 34, 44, 52
  ];
  var out = "";
  for (var i = 0; i < TAB.length; i++) {
    var idx = TAB[i];
    if (idx < orig.length) out += orig.charAt(idx);
  }
  return out.substring(0, 32);
}

function enc(v) {
  return encodeURIComponent(String(v).replace(/[!'()*]/g, ""));
}
