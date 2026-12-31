import { measurementId, measurementPath, publicHome } from "./measurement";

export function measurementFrame(request: Request) {
  const id = measurementId();
  const h = request.headers;
  const origin = new URL(publicHome).origin;
  if (
    !id ||
    request.method !== "GET" ||
    (h.get("host") ?? new URL(request.url).host) !== new URL(publicHome).host ||
    new URL(request.url).pathname !== measurementPath ||
    new URL(request.url).search ||
    h.get("sec-fetch-dest") !== "iframe" ||
    h.get("sec-fetch-site") !== "same-origin" ||
    h.has("authorization") ||
    h.has("referer") ||
    h.get("sec-gpc") === "1" ||
    h.get("dnt") === "1" ||
    h.get("cookie")?.includes("session-token")
  ) {
    return new Response(null, {
      status: 404,
      headers: { "Cache-Control": "no-store" },
    });
  }
  const nonce = crypto.randomUUID();
  // An opaque sandbox cannot inspect its parent. Only the parent may start the tag.
  const html = `<!doctype html><meta charset="utf-8"><title>SelahKeep</title>
<script nonce="${nonce}">
addEventListener("message", function start(event) {
  if(event.source !== parent || event.origin !== "${origin}" || event.data !== "count" || parent === window) return;
  removeEventListener("message", start);
  // Opaque documents throw on cookie reads. Give the tag an empty, inert interface.
  Object.defineProperty(document,"cookie",{get:()=>"",set:()=>{}});
  window.dataLayer = [];
  function gtag(){dataLayer.push(arguments)}
  window.gtag=gtag;
  gtag("consent","default",{ad_storage:"denied",ad_user_data:"denied",ad_personalization:"denied",analytics_storage:"denied"});
  gtag("set","send_page_view",false);
  gtag("js",new Date());
  const fixed = {page_location:"${publicHome}",page_referrer:"",page_title:"SelahKeep"};
  gtag("set",fixed);
  gtag("config","${id}",{...fixed,send_page_view:false,ignore_referrer:true,allow_google_signals:false,allow_ad_personalization_signals:false,storage:"none",client_id:crypto.randomUUID()});
  gtag("event","page_view",{send_to:"${id}",...fixed});
  const tag=document.createElement("script");
  tag.referrerPolicy="no-referrer";
  tag.src="https://www.googletagmanager.com/gtag/js?id=${id}";
  document.head.append(tag);
});
</script>`;
  return new Response(html, {
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "Cache-Control": "private, no-store",
      "X-Robots-Tag": "noindex, nofollow",
      "Referrer-Policy": "no-referrer",
      "Content-Security-Policy": `sandbox allow-scripts; default-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors ${origin}; script-src 'nonce-${nonce}' https://www.googletagmanager.com; connect-src https://www.google-analytics.com https://region1.google-analytics.com; img-src https://www.google-analytics.com https://region1.google-analytics.com`,
    },
  });
}
