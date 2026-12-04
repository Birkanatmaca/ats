import { StrictMode } from "react";
import { renderToString } from "react-dom/server";
import { createStaticHandler, createStaticRouter, StaticRouterProvider } from "react-router-dom";
import { routes } from "./App";
import { ssrSeo } from "./components/PageSeo";
import { sitemapEntries } from "./lib/seo";

/**
 * Derleme sırasında her sayfayı gerçek React bileşenleriyle HTML'e çevirir (scripts/prerender-static.mjs).
 * Arama motorları JavaScript çalıştırmadan ziyaretçinin gördüğü içeriğin aynısını okur.
 */
const handler = createStaticHandler(routes);

export const prerenderPaths = sitemapEntries().map((entry) => entry.path);

export async function render(path: string) {
  const context = await handler.query(new Request(`https://prerender.local${path}`));
  if (context instanceof Response) throw new Error(`Beklenmeyen yönlendirme: ${path}`);
  ssrSeo.current = null;
  const router = createStaticRouter(handler.dataRoutes, context);
  const html = renderToString(
    <StrictMode>
      <StaticRouterProvider router={router} context={context} hydrate={false} />
    </StrictMode>
  );
  return { html, seo: ssrSeo.current as typeof ssrSeo.current };
}
