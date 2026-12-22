export const onRequest: PagesFunction = async (context) => {
  const url = new URL(context.request.url);
  if (url.pathname.startsWith("/portal/us//risk")) {
    url.pathname = url.pathname.replace(/\/{2,}/g, "/");
    return Response.redirect(url.toString(), 302);
  }
  return context.next();
};
