/* 页面通用提取：在真实 WebView 里跑完 JS 后调用
 * 按平台特征依次尝试，返回第一个可用的媒体地址；取不到返回空串。
 * 平台改版时改这里，配合规则热更下发，不用重新发版。
 */
function extract() {
  var url = "";

  // 1) 小红书：__INITIAL_STATE__ 里的 noteDetailMap
  url = fromXhs();
  if (url) return url;

  // 2) 快手：__APOLLO_STATE__ 里的 playUrl / photoUrl
  url = fromKuaishou();
  if (url) return url;

  // 3) 微博：页面里的 stream_url / stream_url_hd
  url = fromHtml(/stream_url(?:_hd)?\\?"\s*:\s*\\?"([^"\\]+)/);
  if (url) return url;

  // 4) 通用：页面里任何 .mp4 地址
  url = fromHtml(/https?:\\?\/\\?\/[^"'\\\s]+?\.mp4[^"'\\\s]*/);
  if (url) return url;

  // 5) 最后看 video 标签（blob: 是 MSE，不能下）
  url = fromVideoTag();
  if (url) return url;

  return "";
}

function fromXhs() {
  try {
    var st = window.__INITIAL_STATE__;
    if (!st) return "";
    // 移动端页面结构（当前线上返回的就是这个）
    var note = st.noteData && st.noteData.data && st.noteData.data.noteData;
    var url = streamsOf(note && note.video);
    if (url) return url;
    // 桌面端老结构：note.noteDetailMap[noteId].note
    var map = st.note && st.note.noteDetailMap;
    if (map) {
      for (var key in map) {
        url = streamsOf(map[key] && map[key].note && map[key].note.video);
        if (url) return url;
      }
    }
  } catch (e) {
  }
  return "";
}

/** h265 码流才是无水印的（h264 里烧了作者昵称和 logo） */
function streamsOf(video) {
  var stream = video && video.media && video.media.stream;
  if (!stream) return "";
  var groups = [stream.h265, stream.h264, stream.av1];
  for (var g = 0; g < groups.length; g++) {
    var list = groups[g] || [];
    for (var i = 0; i < list.length; i++) {
      if (list[i] && list[i].masterUrl) return clean(list[i].masterUrl);
    }
  }
  return "";
}

function fromKuaishou() {
  var found = "";
  try {
    var roots = [window.__APOLLO_STATE__, window.__INITIAL_STATE__, window.__NUXT__];
    for (var r = 0; r < roots.length; r++) {
      walk(roots[r], 0, function (v) {
        if (!found) found = v;
      });
      if (found) return clean(found);
    }
  } catch (e) {
  }
  return found ? clean(found) : "";
}

function walk(node, depth, hit) {
  if (depth > 9 || !node || typeof node !== "object") return;
  for (var key in node) {
    var value = node[key];
    if (typeof value === "string") {
      if (/^https?:\/\/[^"'\s]+\.mp4/i.test(value) || /^https?:\/\/[^"'\s]*kwaicdn/i.test(value)) {
        hit(value);
        return;
      }
    } else if (value && typeof value === "object") {
      walk(value, depth + 1, hit);
    }
  }
}

function fromHtml(pattern) {
  try {
    var html = document.documentElement.innerHTML;
    var m = html.match(pattern);
    if (m) return clean(m[1] || m[0]);
  } catch (e) {
  }
  return "";
}

function fromVideoTag() {
  try {
    var list = document.querySelectorAll("video");
    for (var i = 0; i < list.length; i++) {
      var v = list[i];
      var src = v.currentSrc || v.src || "";
      if (src && src.indexOf("blob:") !== 0) return clean(src);
      var sources = v.querySelectorAll("source");
      for (var j = 0; j < sources.length; j++) {
        if (sources[j].src && sources[j].src.indexOf("blob:") !== 0) return clean(sources[j].src);
      }
    }
  } catch (e) {
  }
  return "";
}

function clean(u) {
  if (!u) return "";
  return String(u)
    .replace(/\\u002F/g, "/")
    .replace(/\\u0026/g, "&")
    .replace(/\\\//g, "/")
    .replace(/&amp;/g, "&")
    .trim();
}
