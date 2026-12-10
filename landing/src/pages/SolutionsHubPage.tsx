import { Link } from "react-router-dom";
import { ArrowRight } from "lucide-react";
import { PageHero } from "../components/PageHero";
import { PageSeo } from "../components/PageSeo";
import { solutionsHubJsonLd, SEO } from "../lib/seo";
import { solutionPagesByCategory } from "../lib/solution-pages";
import "../styles/home.css";
import "../styles/simple.css";
import "../styles/content.css";

export function SolutionsHubPage() {
  return (
    <>
      <PageSeo
        description="OGTA çözümleri: okul yönetim sistemi, öğrenci takip sistemi, okul takip sistemi, yoklama, ders programı, veli takip, servis takibi ve rehberlik. Hepsi aynı okul yazılımında."
        jsonLd={solutionsHubJsonLd()}
        keywords={SEO.keywords}
        path="/cozumler"
        title="Okul Yazılımı Çözümleri | OGTA — Yönetim, Takip ve Modüller"
      />
      <main className="lp-home sp cp">
        <PageHero
          eyebrow="Çözümler"
          lead="Okul yönetimi, öğrenci ve okul takibi, yoklama, ders programı, veli iletişimi ve servis: hepsi aynı okul yazılımının parçası. İlgilendiğiniz konuyu seçin."
          title={
            <>
              Okulun her işi için <span className="lp-mark">tek platform.</span>
            </>
          }
        />
        <div className="lp-container cp-body">
          <nav aria-label="Sayfa yolu" className="cp-crumbs">
            <Link to="/">Anasayfa</Link>
            <span aria-hidden="true">/</span>
            <span aria-current="page">Çözümler</span>
          </nav>

          {solutionPagesByCategory.map((group) =>
            group.pages.length > 0 ? (
              <section aria-labelledby={`hub-${group.category}`} className="cp-block" key={group.category}>
                <h2 id={`hub-${group.category}`}>{group.label}</h2>
                <ul className="cp-cards">
                  {group.pages.map((page) => (
                    <li key={page.path}>
                      <h3>
                        <Link to={page.path}>{page.shortLabel}</Link>
                      </h3>
                      <p>{page.summary}</p>
                      <Link aria-label={`${page.shortLabel} sayfasını incele`} className="cp-cards__more" to={page.path}>
                        İncele <ArrowRight aria-hidden size={16} />
                      </Link>
                    </li>
                  ))}
                </ul>
              </section>
            ) : null
          )}

          <section className="sp-callout">
            <div>
              <h2>Nereden başlayacağınızı birlikte belirleyelim.</h2>
              <p>Okulunuzun ihtiyacını anlatın; hangi modüllerin işinize yarayacağını demo görüşmesinde gösterelim.</p>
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
