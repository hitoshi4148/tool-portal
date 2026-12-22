const RISK_PREFIX = "/portal/us/risk";
const PRODUCTION_ORIGIN = "https://turf-disease-forecast.pages.dev";
const LOCAL_ORIGIN = "http://127.0.0.1:8790";

function upstreamOrigin(requestUrl: URL): string {
  const host = requestUrl.hostname;
  if (host === "127.0.0.1" || host === "localhost") {
    return LOCAL_ORIGIN;
  }
  return PRODUCTION_ORIGIN;
}

function upstreamPath(pathname: string): string {
  const normalized = pathname.replace(/\/{2,}/g, "/");
  if (normalized === RISK_PREFIX || normalized === `${RISK_PREFIX}/`) {
    return "/";
  }
  if (normalized.startsWith(`${RISK_PREFIX}/`)) {
    return normalized.slice(RISK_PREFIX.length) || "/";
  }
  return "/";
}

function rewriteRootPaths(text: string): string {
  return text
    .replace(/(href|src)=(["'])\/(?!\/|portal\/us\/risk\/)/g, `$1=$2${RISK_PREFIX}/`)
    .replace(
      /(["'`])\/(api\/|images\/|facilities\.json|styles\.css|app\.js|grow-and-progress-logo\.png)/g,
      `$1${RISK_PREFIX}/$2`
    );
}

function shouldRewrite(contentType: string): boolean {
  return /text\/html|javascript|ecmascript/i.test(contentType);
}

export const onRequest: PagesFunction = async (context) => {
  const requestUrl = new URL(context.request.url);
  const origin = upstreamOrigin(requestUrl);
  const target = new URL(upstreamPath(requestUrl.pathname) + requestUrl.search, origin);

  const headers = new Headers(context.request.headers);
  headers.set("Host", target.host);
  headers.set("X-Lawnera-Forecast-Proxy", "1");
  headers.delete("cf-connecting-ip");

  const upstream = await fetch(target.toString(), {
    method: context.request.method,
    headers,
    body:
      context.request.method !== "GET" && context.request.method !== "HEAD"
        ? context.request.body
        : undefined,
    redirect: "manual",
  });

  const responseHeaders = new Headers(upstream.headers);
  const location = responseHeaders.get("Location");
  if (location) {
    try {
      const redirected = new URL(location, origin);
      if (redirected.origin === new URL(origin).origin) {
        const path = redirected.pathname === "/" ? `${RISK_PREFIX}/` : `${RISK_PREFIX}${redirected.pathname}`;
        responseHeaders.set("Location", `${path}${redirected.search}`);
      }
    } catch {
      /* keep the original Location */
    }
  }

  const contentType = responseHeaders.get("Content-Type") || "";
  if (!shouldRewrite(contentType) || context.request.method === "HEAD") {
    return new Response(upstream.body, {
      status: upstream.status,
      statusText: upstream.statusText,
      headers: responseHeaders,
    });
  }

  const rewritten = rewriteRootPaths(await upstream.text());
  responseHeaders.delete("Content-Length");
  responseHeaders.delete("Content-Encoding");
  return new Response(rewritten, {
    status: upstream.status,
    statusText: upstream.statusText,
    headers: responseHeaders,
  });
};
