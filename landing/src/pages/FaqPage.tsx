import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { AnimatePresence, motion } from "motion/react";
import { ArrowRight, Plus, Search } from "lucide-react";
import { PageHero } from "../components/PageHero";
import { PageSeo } from "../components/PageSeo";
import { Reveal } from "../components/home/HomeSections";
import { FAQ_CATEGORIES } from "../lib/faq";
import "../styles/home.css";
import "../styles/simple.css";

export function FaqPage() {
  const [category, setCategory] = useState<string>("all");
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState<string | null>(null);

  const items = useMemo(() => {
    const needle = query.trim().toLocaleLowerCase("tr");
    return FAQ_CATEGORIES.filter((group) => category === "all" || group.id === category).flatMap((group) =>
      group.items
        .filter((item) => !needle || `${item.question} ${item.answer}`.toLocaleLowerCase("tr").includes(needle))
        .map((item) => ({ ...item, group: group.title }))
    );
  }, [category, query]);

  return (
    <>
      <PageSeo
        description="OGTA hakkında sık sorulan sorular: modüller, OGTA.ai, modüler lisanslama, KVKK, kurulum ve destek."
        includeFaqSchema
        path="/sss"
        title="Sık Sorulan Sorular | OGTA"
      />
      <main className="lp-home sp">
        <PageHero
          eyebrow="Sık sorulan sorular"
          lead="OGTA, modüller, ogta.ai, lisanslama ve güvenlik hakkında en çok merak edilenler."
          title={
            <>
              Aklınızdaki soru <span className="lp-mark lp-mark--mint">burada olabilir.</span>
            </>
          }
        >
          <label className="sp-search">
            <Search aria-hidden size={18} />
            <input
              aria-label="Sorularda ara"
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Sorularda ara…"
              type="search"
              value={query}
            />
          </label>
        </PageHero>

        <section className="sp-section">
          <div className="lp-container sp-faq">
            <div aria-label="Kategoriler" className="sp-chips" role="tablist">
              <button aria-selected={category === "all"} className={category === "all" ? "is-active" : undefined} onClick={() => setCategory("all")} role="tab" type="button">
                Tümü
              </button>
              {FAQ_CATEGORIES.map((group) => (
                <button
                  aria-selected={category === group.id}
                  className={category === group.id ? "is-active" : undefined}
                  key={group.id}
                  onClick={() => setCategory(group.id)}
                  role="tab"
                  type="button"
                >
                  {group.title}
                </button>
              ))}
            </div>

            <div className="sp-accordion">
              {items.length === 0 ? (
                <p className="sp-empty">
                  Aramanızla eşleşen soru bulunamadı. <Link to="/iletisim">Bize yazın</Link>, yanıtlayalım.
                </p>
              ) : null}
              {items.map((item) => {
                const isOpen = open === item.question;
                return (
                  <article className={`sp-qa${isOpen ? " is-open" : ""}`} key={item.question}>
                    <button aria-expanded={isOpen} onClick={() => setOpen(isOpen ? null : item.question)} type="button">
                      <span>
                        <small>{item.group}</small>
                        {item.question}
                      </span>
                      <i aria-hidden>
                        <Plus size={18} />
                      </i>
                    </button>
                    <AnimatePresence initial={false}>
                      {isOpen ? (
                        <motion.div
                          animate={{ height: "auto", opacity: 1 }}
                          exit={{ height: 0, opacity: 0 }}
                          initial={{ height: 0, opacity: 0 }}
                          transition={{ duration: 0.26, ease: "easeOut" }}
                        >
                          <p>{item.answer}</p>
                        </motion.div>
                      ) : null}
                    </AnimatePresence>
                  </article>
                );
              })}
            </div>
          </div>
        </section>

        <section className="sp-section">
          <div className="lp-container">
            <Reveal className="sp-callout">
              <div>
                <h2>Cevabını bulamadınız mı?</h2>
                <p>Sorunuzu yazın; demo, teklif ya da teknik konularda yardımcı olalım.</p>
              </div>
              <Link className="lp-btn lp-btn--light" to="/iletisim">
                Bize yazın <ArrowRight aria-hidden size={18} />
              </Link>
            </Reveal>
          </div>
        </section>
      </main>
    </>
  );
}
