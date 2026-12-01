import { Link } from "react-router-dom";
import { Mail } from "lucide-react";
import { PageSeo } from "../components/PageSeo";
import { CONTACT_EMAIL } from "../lib/constants";
import { legalPages, legalUpdated, type LegalPageContent } from "../lib/legal";
import "../styles/pages.css";

function slug(text: string) {
  return text
    .toLocaleLowerCase("tr")
    .replace(/[^a-z0-9çğıöşü]+/g, "-")
    .replace(/^-|-$/g, "");
}

/** Gizlilik, KVKK, kullanım koşulları, hesap silme, destek vb. sayfaların ortak şablonu. */
export function LegalPage({ page }: { page: LegalPageContent }) {
  return (
    <>
      <PageSeo description={page.description} path={page.path} title={`${page.title} | OGTA`} />
      <main className="lg">
        <div className="lg__container">
          <aside className="lg__side">
            <p className="lg__side-title">Yasal ve destek</p>
            <nav aria-label="Yasal sayfalar">
              {legalPages.map((item) => (
                <Link className={item.path === page.path ? "is-active" : undefined} key={item.path} to={item.path}>
                  {item.navLabel}
                </Link>
              ))}
            </nav>
            <a className="lg__mail" href={`mailto:${CONTACT_EMAIL}`}>
              <Mail aria-hidden size={16} /> {CONTACT_EMAIL}
            </a>
          </aside>

          <article className="lg__doc">
            <header className="lg__head">
              <p className="lg__updated">Son güncelleme: {legalUpdated}</p>
              <h1>{page.title}</h1>
              <p className="lg__intro">{page.intro}</p>
            </header>

            <nav aria-label="Bu sayfada" className="lg__toc">
              {page.sections.map((section, index) => (
                <a href={`#${slug(section.heading)}`} key={section.heading}>
                  <span>{index + 1}</span> {section.heading}
                </a>
              ))}
            </nav>

            {page.sections.map((section, index) => (
              <section className="lg__section" id={slug(section.heading)} key={section.heading}>
                <h2>
                  <span>{index + 1}</span> {section.heading}
                </h2>
                {section.items ? (
                  <ul>
                    {section.items.map((item) => (
                      <li key={item}>{item}</li>
                    ))}
                  </ul>
                ) : null}
                {section.paragraphs?.map((paragraph) => <p key={paragraph}>{paragraph}</p>)}
              </section>
            ))}
          </article>
        </div>
      </main>
    </>
  );
}
