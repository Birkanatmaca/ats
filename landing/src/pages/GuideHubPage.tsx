import { Link } from "react-router-dom";
import { ArrowRight } from "lucide-react";
import { PageHero } from "../components/PageHero";
import { PageSeo } from "../components/PageSeo";
import { formatGuideDate, guideArticles } from "../lib/guides";
import { guideHubJsonLd } from "../lib/seo";
import "../styles/home.css";
import "../styles/simple.css";
import "../styles/content.css";

export function GuideHubPage() {
  return (
    <>
      <PageSeo
        description="Okul yöneticileri için rehber yazıları: öğrenci takibi, devamsızlık, ders programı, veli iletişimi, servis takibi ve okul yazılımı seçimi üzerine uygulanabilir bilgiler."
        jsonLd={guideHubJsonLd()}
        path="/blog"
        title="Rehber: Okul Yönetimi Üzerine Yazılar | OGTA"
      />
      <main className="lp-home sp cp">
        <PageHero
          eyebrow="Rehber"
          lead="Öğrenci takibi, devamsızlık, ders programı, veli iletişimi ve okul yazılımı seçimi üzerine, okul yöneticileri için yazılmış uygulanabilir yazılar."
          title={
            <>
              Okul yönetimi için <span className="lp-mark lp-mark--mint">kısa rehberler.</span>
            </>
          }
        />
        <div className="lp-container cp-body">
          <nav aria-label="Sayfa yolu" className="cp-crumbs">
            <Link to="/">Anasayfa</Link>
            <span aria-hidden="true">/</span>
            <span aria-current="page">Rehber</span>
          </nav>

          <ul className="cp-cards cp-cards--posts">
            {guideArticles.map((article) => (
              <li key={article.path}>
                <p className="cp-cards__tag">{article.topic}</p>
                <h2>
                  <Link to={article.path}>{article.h1}</Link>
                </h2>
                <p>{article.summary}</p>
                <p className="cp-cards__meta">
                  <time dateTime={article.published}>{formatGuideDate(article.published)}</time> · {article.readingMinutes} dk okuma
                </p>
                <Link aria-label={`${article.h1} yazısını oku`} className="cp-cards__more" to={article.path}>
                  Yazıyı oku <ArrowRight aria-hidden size={16} />
                </Link>
              </li>
            ))}
          </ul>

          <section className="sp-callout">
            <div>
              <h2>OGTA'yı yakından görün.</h2>
              <p>Yazılarda anlatılan düzenin OGTA'da nasıl işlediğini çözüm sayfalarında inceleyin.</p>
            </div>
            <Link className="lp-btn lp-btn--light" to="/cozumler">
              Çözümler <ArrowRight aria-hidden size={18} />
            </Link>
          </section>
        </div>
      </main>
    </>
  );
}
