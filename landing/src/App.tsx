import { useState } from "react";
import { createBrowserRouter, RouterProvider, type RouteObject } from "react-router-dom";
import { SiteLayout } from "./layouts/SiteLayout";
import { SolutionPageLayout } from "./components/SolutionPageLayout";
import { AboutPage } from "./pages/AboutPage";
import { ContactPage } from "./pages/ContactPage";
import { FaqPage } from "./pages/FaqPage";
import { GuideHubPage } from "./pages/GuideHubPage";
import { GuidePage } from "./pages/GuidePage";
import { HomePage } from "./pages/HomePage";
import { LegalPage } from "./pages/LegalPage";
import { LicensingPage } from "./pages/LicensingPage";
import { NotFoundPage } from "./pages/NotFoundPage";
import { SolutionsHubPage } from "./pages/SolutionsHubPage";
import { guideArticles } from "./lib/guides";
import { legalPages } from "./lib/legal";
import { solutionPages } from "./lib/solution-pages";

/** Tarayıcı ve derleme sırasındaki ön-oluşturma (entry-server.tsx) aynı rota listesini kullanır. */
export const routes: RouteObject[] = [
  {
    element: <SiteLayout />,
    children: [
      { index: true, element: <HomePage /> },
      { path: "hakkimizda", element: <AboutPage /> },
      { path: "lisanslama", element: <LicensingPage /> },
      { path: "sss", element: <FaqPage /> },
      { path: "iletisim", element: <ContactPage /> },
      { path: "cozumler", element: <SolutionsHubPage /> },
      { path: "blog", element: <GuideHubPage /> },
      ...guideArticles.map((article) => ({
        path: article.path.replace(/^\//, ""),
        element: <GuidePage article={article} />
      })),
      ...solutionPages.map((page) => ({
        path: page.path.replace(/^\//, ""),
        element: <SolutionPageLayout config={page} />
      })),
      ...legalPages.map((page) => ({
        path: page.path.replace(/^\//, ""),
        element: <LegalPage page={page} />
      })),
      { path: "*", element: <NotFoundPage /> }
    ]
  }
];

export function App() {
  // Yönlendirici yalnızca tarayıcıda kurulur; modül sunucuda içe aktarıldığında window gerekmez.
  const [router] = useState(() => createBrowserRouter(routes));
  return <RouterProvider router={router} />;
}
