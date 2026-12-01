import { useEffect } from "react";
import {
  HomeAi,
  HomeCta,
  HomeFeatures,
  HomeHero,
  HomeJourney,
  HomeManifesto,
  HomeRoles,
  HomeSolutions,
  HomeStats
} from "../components/home/HomeSections";
import { PageSeo } from "../components/PageSeo";
import { SEO } from "../lib/seo";
import "../styles/home.css";

export function HomePage() {
  useEffect(() => {
    if ("scrollRestoration" in window.history) {
      window.history.scrollRestoration = "manual";
    }

    window.scrollTo(0, 0);

    if (window.location.hash) {
      window.history.replaceState(null, "", window.location.pathname);
    }
  }, []);

  return (
    <>
      <PageSeo description={SEO.description} path="/" title={SEO.title} />
      <main className="lp-home">
        <HomeHero />
        <HomeManifesto />
        <HomeRoles />
        <HomeJourney />
        <HomeFeatures />
        <HomeStats />
        <HomeAi />
        <HomeSolutions />
        <HomeCta />
      </main>
    </>
  );
}
