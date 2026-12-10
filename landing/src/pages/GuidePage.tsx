import { Link } from "react-router-dom";
import { ArrowRight, CalendarDays, Clock } from "lucide-react";
import { PageHero } from "../components/PageHero";
import { PageSeo } from "../components/PageSeo";
import { formatGuideDate, guideArticles, type GuideArticle } from "../lib/guides";
import { guideJsonLd } from "../lib/seo";
import "../styles/home.css";
import "../styles/simple.css";
import "../styles/content.css";

export function GuidePage({ article }: { article: GuideArticle }) {
  const related = article.related
    .map((path) => guideArticles.find((item) => item.path === path))
    .filter((item): item is GuideArticle => Boolean(item));

  return (
    <>
      <PageSeo
        description={article.metaDescription}
        jsonLd={guideJsonLd(article)}
        ogType="article"
        path={article.path}
        title={article.title}
      />
      <main className="lp-home sp cp cp--article">
        <PageHero eyebrow={`Rehber · ${article.topic}`} lead={article.lead} title={article.h1}>
          <p className="cp-meta">
            <span>
              <CalendarDays aria-hidden size={16} />
              <time dateTime={article.published}>{formatGuideDate(article.published)}</time>
            </span>
            <span>
              <Clock aria-hidden size={16} />
              {article.readingMinutes} dk okuma
            </span>
            <span>OGTA ekibi</span>
          </p>
        </PageHero>

        <div className="lp-container cp-body">
          <nav aria-label="Sayfa yolu" className="cp-crumbs">
            <Link to="/">Anasayfa</Link>
            <span aria-hidden="true">/</span>
            <Link to="/blog">Rehber</Link>
            <span aria-hidden="true">/</span>
            <span aria-current="page">{article.topic}</span>
          </nav>

          <article className="cp-prose cp-prose--article">
            {article.blocks.map((block) => (
              <section key={block.heading}>
                <h2>{block.heading}</h2>
                {block.paragraphs.map((paragraph) => (
                  <p key={paragraph.slice(0, 48)}>{paragraph}</p>
                ))}
                {block.list ? (
                  <ul>
                    {block.list.map((item) => (
                      <li key={item.slice(0, 48)}>{item}</li>
                    ))}
                  </ul>
                ) : null}
              </section>
            ))}
          </article>

          <section className="sp-callout">
            <div>
              <h2>{article.cta.label}</h2>
              <p>{article.cta.text}</p>
            </div>
            <Link className="lp-btn lp-btn--light" to={article.cta.href}>
              İncele <ArrowRight aria-hidden size={18} />
            </Link>
          </section>

          {related.length > 0 ? (
            <aside aria-labelledby="cp-more-title" className="cp-block">
              <h2 id="cp-more-title">Diğer rehber yazıları</h2>
              <ul className="cp-cards cp-cards--3">
                {related.map((item) => (
                  <li key={item.path}>
                    <p className="cp-cards__tag">{item.topic}</p>
                    <h3>
                      <Link to={item.path}>{item.h1}</Link>
                    </h3>
                    <p>{item.summary}</p>
                  </li>
                ))}
              </ul>
            </aside>
          ) : null}
        </div>
      </main>
    </>
  );
}
