export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const response = await env.ASSETS.fetch(request);
    if (response.status !== 404) return response;
    if (request.method !== "GET" && request.method !== "HEAD") return response;
    if (!/text\/html|\*\/\*/.test(request.headers.get("Accept") ?? "")) return response;
    if (url.pathname.includes(".")) return response;
    return env.ASSETS.fetch(new Request(new URL("/index.html", url), request));
  },
};
