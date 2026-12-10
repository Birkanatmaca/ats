import { Link } from "react-router-dom";
import { ArrowRight, Check } from "lucide-react";
import { SEO_CATEGORIES } from "../lib/seo-keywords";
import type { SolutionPageConfig } from "../lib/solution-pages";
import type { Screenshot } from "../lib/screenshots";
import { solutionPageJsonLd } from "../lib/seo";
import { PageHero } from "./PageHero";
import { PageSeo } from "./PageSeo";
import "../styles/home.css";
import "../styles/simple.css";
import "../styles/content.css";

export function ScreenshotFigure({ shot, eager = false }: { shot: Screenshot; eager?: boolean }) {
  return (
    <figure className="cp-shot">
      <div className="cp-shot__frame">
        <img
          alt={shot.alt}
          decoding="async"
          height={shot.height}
          loading={eager ? "eager" : "lazy"}
          src={shot.src}
          width={shot.width}
        />
      </div>
      <figcaption>{shot.caption}</figcaption>
    </figure>
  );
}

export function SolutionPageLayout({ config }: { config: SolutionPageConfig }) {
  const [firstShot, ...otherShots] = config.screenshots;
  const [firstSection, ...otherSections] = config.sections;

  return (
    <>
      <PageSeo
        description={config.metaDescription}
        jsonLd={solutionPageJsonLd(config)}
        keywords={config.keywords}
        path={config.path}
        title={config.title}
      />
      <main className="lp-home sp cp">
        <PageHero eyebrow={SEO_CATEGORIES[config.category]} lead={config.lead} title={config.h1}>
          <div className="cp-hero-actions">
            <Link className="lp-btn lp-btn--primary" to="/iletisim">
              Demo isteyin <ArrowRight aria-hidden size={18} />
            </Link>
            <Link className="lp-btn lp-btn--ghost" to="/lisanslama">
              Paketleri görün
            </Link>
          </div>
        </PageHero>

        <div className="lp-container cp-body">
          <nav aria-label="Sayfa yolu" className="cp-crumbs">
            <Link to="/">Anasayfa</Link>
            <span aria-hidden="true">/</span>
            <Link to="/cozumler">Çözümler</Link>
            <span aria-hidden="true">/</span>
            <span aria-current="page">{config.shortLabel}</span>
          </nav>

          {firstShot ? <ScreenshotFigure eager shot={firstShot} /> : null}

          <section className="cp-prose">
            <h2>{firstSection.title}</h2>
            {firstSection.paragraphs.map((paragraph) => (
              <p key={paragraph.slice(0, 48)}>{paragraph}</p>
            ))}
          </section>

          {config.steps && config.steps.length > 0 ? (
            <section aria-labelledby="cp-steps-title" className="cp-block">
              <h2 id="cp-steps-title">Nasıl çalışır?</h2>
              <ol className="cp-steps">
                {config.steps.map((step, index) => (
                  <li key={step.title}>
                    <span aria-hidden className="cp-steps__num">
                      {index + 1}
                    </span>
                    <h3>{step.title}</h3>
                    <p>{step.text}</p>
                  </li>
                ))}
              </ol>
            </section>
          ) : null}

          {otherSections.map((section, index) => (
            <div className="cp-group" key={section.title}>
              <section className="cp-prose">
                <h2>{section.title}</h2>
                {section.paragraphs.map((paragraph) => (
                  <p key={paragraph.slice(0, 48)}>{paragraph}</p>
                ))}
              </section>
              {index === 0 && otherShots[0] ? <ScreenshotFigure shot={otherShots[0]} /> : null}
            </div>
          ))}

          {config.roles && config.roles.length > 0 ? (
            <section aria-labelledby="cp-roles-title" className="cp-block">
              <h2 id="cp-roles-title">Kim ne görür?</h2>
              <dl className="cp-roles">
                {config.roles.map((item) => (
                  <div key={item.role}>
                    <dt>{item.role}</dt>
                    <dd>{item.text}</dd>
                  </div>
                ))}
              </dl>
            </section>
          ) : null}

          {config.highlights && config.highlights.length > 0 ? (
            <section aria-labelledby="cp-highlights-title" className="cp-block">
              <h2 id="cp-highlights-title">Öne çıkanlar</h2>
              <ul className="cp-checks">
                {config.highlights.map((item) => (
                  <li key={item}>
                    <Check aria-hidden size={18} strokeWidth={2.6} />
                    {item}
                  </li>
                ))}
              </ul>
            </section>
          ) : null}

          {config.useCases && config.useCases.length > 0 ? (
            <section aria-labelledby="cp-usecases-title" className="cp-block">
              <h2 id="cp-usecases-title">Bir okul gününde</h2>
              <ul className="cp-cards cp-cards--3">
                {config.useCases.map((item) => (
                  <li key={item.title}>
                    <h3>{item.title}</h3>
                    <p>{item.description}</p>
                  </li>
                ))}
              </ul>
            </section>
          ) : null}

          {config.comparisonRows && config.comparisonRows.length > 0 ? (
            <section aria-labelledby="cp-compare-title" className="cp-block">
              <h2 id="cp-compare-title">OGTA ile ve OGTA'sız</h2>
              <div className="cp-table-wrap">
                <table className="cp-table">
                  <thead>
                    <tr>
                      <th scope="col">Konu</th>
                      <th scope="col">OGTA ile</th>
                      <th scope="col">Kâğıt ve tabloyla</th>
                    </tr>
                  </thead>
                  <tbody>
                    {config.comparisonRows.map((row) => (
                      <tr key={row.label}>
                        <th scope="row">{row.label}</th>
                        <td>{row.ogta}</td>
                        <td>{row.legacy}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          ) : null}

          <section aria-labelledby="cp-features-title" className="cp-block">
            <h2 id="cp-features-title">Özellikler</h2>
            <ul className="cp-cards">
              {config.features.map((feature) => (
                <li key={feature.title}>
                  <h3>{feature.title}</h3>
                  <p>{feature.text}</p>
                </li>
              ))}
            </ul>
          </section>

          <section aria-labelledby="cp-faq-title" className="cp-block">
            <h2 id="cp-faq-title">Sık sorulan sorular</h2>
            <dl className="cp-faq">
              {config.faq.map((item) => (
                <div key={item.question}>
                  <dt>{item.question}</dt>
                  <dd>{item.answer}</dd>
                </div>
              ))}
            </dl>
          </section>

          <aside aria-labelledby="cp-related-title" className="cp-block">
            <h2 id="cp-related-title">İlgili sayfalar</h2>
            <div className="cp-links">
              {config.relatedLinks.map((link) => (
                <Link key={link.href} to={link.href}>
                  {link.label} <ArrowRight aria-hidden size={16} />
                </Link>
              ))}
            </div>
          </aside>

          <section className="sp-callout">
            <div>
              <h2>Kendi okulunuzda görün.</h2>
              <p>Kısa bir demo ile müdür, öğretmen ve veli ekranlarını birlikte inceleyelim.</p>
            </div>
            <Link className="lp-btn lp-btn--light" to="/iletisim">
              Demo isteyin <ArrowRight aria-hidden size={18} />
            </Link>
          </section>
        </div>
      </main>
    </>
  );
}
