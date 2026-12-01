import type { ReactNode } from "react";
import { motion } from "motion/react";

/** Alt sayfaların ortak giriş paneli: menünün altında, köşeleri yuvarlak lavanta panel. */
export function PageHero({ eyebrow, title, lead, children }: { eyebrow: string; title: ReactNode; lead: string; children?: ReactNode }) {
  return (
    <section className="sp-hero">
      <div className="sp-hero__panel">
        <span aria-hidden className="lp-blob lp-blob--violet" />
        <span aria-hidden className="lp-blob lp-blob--coral" />
      </div>
      <div className="lp-container sp-hero__inner">
        <motion.p animate={{ opacity: 1, y: 0 }} className="lp-eyebrow" initial={{ opacity: 0, y: 14 }} transition={{ duration: 0.45 }}>
          {eyebrow}
        </motion.p>
        <motion.h1 animate={{ opacity: 1, y: 0 }} initial={{ opacity: 0, y: 20 }} transition={{ duration: 0.55, delay: 0.06 }}>
          {title}
        </motion.h1>
        <motion.p animate={{ opacity: 1, y: 0 }} className="sp-hero__lead" initial={{ opacity: 0, y: 20 }} transition={{ duration: 0.55, delay: 0.12 }}>
          {lead}
        </motion.p>
        {children ? (
          <motion.div animate={{ opacity: 1, y: 0 }} className="sp-hero__extra" initial={{ opacity: 0, y: 20 }} transition={{ duration: 0.55, delay: 0.18 }}>
            {children}
          </motion.div>
        ) : null}
      </div>
    </section>
  );
}
