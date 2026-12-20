import { Suspense } from "react";
import { io } from "next/cache";
import Link from "next/link";
import { notFound } from "next/navigation";

import { EnquiryForm } from "@/components/sections/enquiry-form";
import { getContactDetails, getDestinations, getDictionary, getServices } from "@/lib/i18n/dictionaries";
import { isLocale, localeNames, locales, type Locale } from "@/lib/i18n/config";

const serviceIcons: Record<string, string> = {
  "study-abroad": "✈",
  admissions: "⌂",
  scholarships: "✦",
  consulting: "◎",
};

const processSteps = ["shareGoals", "explore", "prepare", "progress"] as const;

export default async function Home({ params }: PageProps<"/[lang]">) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();

  return <Suspense fallback={null}><HomeContent locale={lang} /></Suspense>;
}

async function HomeContent({ locale }: { locale: Locale }) {
  const t = await getDictionary(locale);
  const [services, destinations, contact] = await Promise.all([
    getServices(locale, t),
    getDestinations(locale, t),
    getContactDetails(locale),
  ]);

  return (
    <main>
      <header className="site-header">
        <a href="#" className="brand" aria-label={`${t.brand.name} ${t.common.home}`}>
          <span className="brand-logo">ZK</span>
          <span className="brand-copy">
            <strong>{t.brand.name}</strong>
            <small>{t.brand.tagline}</small>
          </span>
        </a>

        <nav className="navigation" aria-label={t.common.home}>
          <a href="#">{t.common.home}</a>
          <a href="#about">{t.common.about}</a>
          <a href="#services">{t.common.services}</a>
          <a href="#destinations">{t.common.destinations}</a>
          <Link href={`/${locale}/portal/login`}>{t.common.studentPortal}</Link>
          <a href="#contact">{t.common.contact}</a>
        </nav>

        <details className="mobile-navigation">
          <summary aria-label={t.common.menu}><span aria-hidden="true">☰</span><span>{t.common.menu}</span></summary>
          <nav className="mobile-navigation-panel" aria-label={t.common.home}>
            <a href="#">{t.common.home}</a>
            <a href="#about">{t.common.about}</a>
            <a href="#services">{t.common.services}</a>
            <a href="#destinations">{t.common.destinations}</a>
            <a href={`/${locale}/portal/login`}>{t.common.studentPortal}</a>
            <a href="#contact">{t.common.contact}</a>
          </nav>
        </details>

        <div className="header-actions">
          <nav className="language-switcher" aria-label={t.common.language}>
            {locales.map((language) => (
              <Link
                key={language}
                href={`/${language}`}
                lang={language}
                aria-current={language === locale ? "page" : undefined}
              >
                {localeNames[language]}
              </Link>
            ))}
          </nav>
          <a href="#contact" className="nav-button">
            {t.common.consultation} <span>↗</span>
          </a>
        </div>
      </header>

      <section className="hero">
        <div className="hero-content">
          <div className="hero-label"><span className="gold-dot" />{t.hero.label}</div>
          <h1>
            {t.hero.title}
            <span>{t.hero.titleHighlight}</span>
            <span className="gold-text">{t.hero.titleAccent}</span>
          </h1>
          <p className="hero-description">{t.hero.description}</p>
          <div className="hero-buttons">
            <a href="#services" className="primary-button">{t.hero.primaryAction} <span>→</span></a>
            <a href="#about" className="outline-button">{t.hero.secondaryAction}</a>
          </div>
          <div className="hero-trust"><span>✦</span>{t.hero.trustMessage}</div>
        </div>

        <div className="hero-image-area">
          <div className="hero-image">
            <div className="image-overlay" />
            <div className="image-caption">
              <span>{t.hero.imageLabel}</span>
              <h2>{t.hero.imageTitle}</h2>
              <p>{t.hero.imageSubtitle}</p>
            </div>
          </div>
          <div className="floating-card">
            <span className="floating-icon">✦</span>
            <div><strong>{t.hero.floatingTitle}</strong><small>{t.hero.floatingDescription}</small></div>
          </div>
        </div>
      </section>

      <section className="intro-section" id="about">
        <div className="intro-heading">
          <span className="section-label">{t.about.label}</span>
          <h2>{t.about.title}<span>{t.about.titleHighlight}</span></h2>
        </div>
        <div className="intro-content">
          <p>{t.about.description}</p>
          <a href="#contact" className="text-link">{t.about.action} <span>→</span></a>
        </div>
      </section>

      <section className="services-section" id="services">
        <div className="section-top">
          <div>
            <span className="section-label">{t.services.label}</span>
            <h2>{t.services.title}</h2>
            <p>{t.services.description}</p>
          </div>
          <a href="#contact" className="text-link">{t.common.exploreMore} <span>→</span></a>
        </div>
        <div className="services-grid">
          {services.map((service, index) => {
            return (
              <article className="service-card" key={service.slug}>
                <div className="service-card-top">
                  <span className="service-icon">{serviceIcons[service.slug] ?? "✦"}</span>
                  <span className="service-number">{String(index + 1).padStart(2, "0")}</span>
                </div>
                <h3>{service.title}</h3>
                <p>{service.description}</p>
                <a href="#contact" aria-label={`${t.common.learnMore}: ${service.title}`}>
                  {t.common.learnMore} <span>→</span>
                </a>
              </article>
            );
          })}
        </div>
      </section>

      <section className="destinations-section" id="destinations">
        <div className="section-top">
          <div>
            <span className="section-label">{t.destinations.label}</span>
            <h2>{t.destinations.title}</h2>
            <p>{t.destinations.description}</p>
          </div>
        </div>
        <div className="destination-grid">
          {destinations.map((destination) => {
            return <article className="destination-card" key={destination.slug}>
              <span className="destination-code">{destination.code}</span>
              <div>
                <span className="destination-label">{t.destinations.cardLabel}</span>
                <h3>{destination.name}</h3>
                <p>{destination.detail}</p>
              </div>
              <a href="#contact" aria-label={`${t.common.contact}: ${destination.name}`}>↗</a>
            </article>;
          })}
        </div>
        <p className="destination-note">{t.destinations.note}</p>
      </section>

      <section className="process-section">
        <div className="process-heading">
          <span className="section-label">{t.process.label}</span>
          <h2>{t.process.title}</h2>
          <p>{t.process.description}</p>
        </div>
        <div className="process-grid">
          {processSteps.map((step, index) => (
            <article className="process-card" key={step}>
              <span>{String(index + 1).padStart(2, "0")}</span>
              <h3>{t.process.steps[step].title}</h3>
              <p>{t.process.steps[step].description}</p>
            </article>
          ))}
        </div>
      </section>

      <section className="cta-section" id="contact">
        <div className="cta-content">
          <span className="section-label">{t.cta.label}</span>
          <h2>{t.cta.title}<span> {t.cta.titleHighlight}</span></h2>
          <p>{t.cta.description}</p>
          {contact && <div className="contact-details">
            {contact.phone && <a href={`tel:${contact.phone}`}>{contact.phone}</a>}
            {contact.email && <a href={`mailto:${contact.email}`}>{contact.email}</a>}
            {contact.whatsapp && <a href={`https://wa.me/${contact.whatsapp.replace(/\D/g, "")}`}>WhatsApp</a>}
            {contact.address && <span>{contact.address}</span>}
          </div>}
        </div>
        <EnquiryForm locale={locale} copy={t.enquiry} />
        <div className="cta-decoration">ZK</div>
      </section>

      <footer className="footer">
        <div className="footer-main">
          <div className="footer-brand">
            <a href="#" className="brand">
              <span className="brand-logo">ZK</span>
              <span className="brand-copy"><strong>{t.brand.name}</strong><small>{t.brand.tagline}</small></span>
            </a>
            <p>{t.footer.description}</p>
          </div>
          <div className="footer-links">
            <h4>{t.footer.explore}</h4>
            <a href="#about">{t.common.about}</a>
            <a href="#services">{t.common.services}</a>
            <a href="#destinations">{t.common.destinations}</a>
            <a href="#contact">{t.common.contact}</a>
          </div>
          <div className="footer-links">
            <h4>{t.footer.studentResources}</h4>
            <a href="#services">{t.footer.admissions}</a>
            <a href="#destinations">{t.footer.universities}</a>
            <a href="#services">{t.footer.scholarships}</a>
            <a href="#contact">{t.footer.consultation}</a>
          </div>
          <div className="footer-links">
            <h4>{t.footer.contact}</h4>
            <p>{t.footer.contactPlaceholder}</p>
            <a href="#contact">{t.footer.sendEnquiry} →</a>
          </div>
        </div>
        <div className="footer-bottom">
          <p>© <Suspense fallback={null}><CurrentYear /></Suspense> {t.brand.name}. {t.footer.copyright}</p>
          <span>{t.brand.tagline}</span>
        </div>
      </footer>
    </main>
  );
}

async function CurrentYear() {
  await io();
  return <>{new Date().getFullYear()}</>;
}
