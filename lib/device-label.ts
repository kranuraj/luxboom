/** A short readable name for the browser, shown to the admin ("Chrome on Android"). */
export function deviceLabel(ua: string) {
  const browser =
    /Opera Mini|OPiOS.*Mini/.test(ua) ? "Opera Mini"
    : /UCBrowser|UCWEB/.test(ua) ? "UC Browser"
    : /Instagram/.test(ua) ? "Instagram in-app browser"
    : /FBAN|FBAV|FB_IAB/.test(ua) ? "Facebook in-app browser"
    : /WhatsApp/.test(ua) ? "WhatsApp in-app browser"
    : /Telegram/.test(ua) ? "Telegram in-app browser"
    : /MiuiBrowser|XiaoMi/.test(ua) ? "Mi Browser"
    : /SamsungBrowser/.test(ua) ? "Samsung Internet"
    : /HuaweiBrowser/.test(ua) ? "Huawei Browser"
    : /Edg(e|A|iOS)?\//.test(ua) ? "Edge"
    : /OPR\/|OPT\//.test(ua) ? "Opera"
    : /CriOS/.test(ua) ? "Chrome"
    : /FxiOS|Firefox\//.test(ua) ? "Firefox"
    : /Chrome\//.test(ua) ? "Chrome"
    : /Safari\//.test(ua) ? "Safari"
    : "Browser";
  const version = (ua.match(/(?:Chrome|CriOS|Version|Firefox|FxiOS)\/(\d+)/) ?? [])[1];
  const os = /Android/.test(ua) ? "Android" : /iPhone|iPad/.test(ua) ? "iOS" : /Windows/.test(ua) ? "Windows" : /Mac OS X/.test(ua) ? "Mac" : /Linux/.test(ua) ? "Linux" : "unknown";
  const iosVersion = (ua.match(/OS (\d+)_(\d+)/) ?? []).slice(1, 3).join(".");
  return `${browser}${version ? ` ${version}` : ""} on ${os}${os === "iOS" && iosVersion ? ` ${iosVersion}` : ""}`;
}
