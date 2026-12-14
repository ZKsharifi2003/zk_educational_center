import { Suspense } from "react";
import { io } from "next/cache";
const services = [
  {
    number: "01",
    title: "Study Abroad Guidance",
    description:
      "Explore international study destinations and discover educational pathways that match your academic ambitions.",
    icon: "✈",
  },
  {
    number: "02",
    title: "University Admissions",
    description:
      "Get guidance with university selection, admission requirements and preparing your application.",
    icon: "⌂",
  },
  {
    number: "03",
    title: "Scholarship Assistance",
    description:
      "Explore scholarship opportunities and receive guidance on preparing your scholarship applications.",
    icon: "✦",
  },
  {
    number: "04",
    title: "Educational Consulting",
    description:
      "Make informed academic decisions with guidance tailored to your educational goals.",
    icon: "◎",
  },
];

const destinations = [
  {
    name: "Turkey",
    detail: "Explore universities and academic programs.",
    code: "TR",
  },
  {
    name: "Germany",
    detail: "Discover international study opportunities.",
    code: "DE",
  },
  {
    name: "Malaysia",
    detail: "Explore diverse educational pathways.",
    code: "MY",
  },
  {
    name: "United Kingdom",
    detail: "Discover higher education opportunities.",
    code: "UK",
  },
];

const steps = [
  {
    number: "01",
    title: "Share Your Goals",
    description: "Tell us about your education, interests and ambitions.",
  },
  {
    number: "02",
    title: "Explore Opportunities",
    description: "Discover suitable universities, programs and destinations.",
  },
  {
    number: "03",
    title: "Prepare Your Application",
    description: "Organize your documents and application requirements.",
  },
  {
    number: "04",
    title: "Move Forward",
    description: "Receive guidance as you progress through your application.",
  },
];

export default function Home() {
  return (
    <main>
      {/* HEADER */}
      <header className="site-header">
        <a href="#" className="brand" aria-label="ZK home">
          <span className="brand-logo">ZK</span>
          <span className="brand-copy">
            <strong>ZK EDUCATIONAL COMPLEX</strong>
            <small>EDUCATION · OPPORTUNITIES · FUTURE</small>
          </span>
        </a>

        <nav className="navigation">
          <a href="#">Home</a>
          <a href="#about">About Us</a>
          <a href="#services">Our Services</a>
          <a href="#destinations">Study Destinations</a>
          <a href="#contact">Contact</a>
        </nav>

        <a href="#contact" className="nav-button">
          Get Consultation <span>↗</span>
        </a>
      </header>

      {/* HERO */}
      <section className="hero">
        <div className="hero-content">
          <div className="hero-label">
            <span className="gold-dot" />
            YOUR JOURNEY. YOUR FUTURE.
          </div>

          <h1>
            Discover a World of
            <span> Educational</span>
            <span className="gold-text"> Opportunities.</span>
          </h1>

          <p className="hero-description">
            Your ambitions deserve a global perspective.
            Explore international educational pathways
            and take your next step with ZK Educational Complex.
          </p>

          <div className="hero-buttons">
            <a href="#services" className="primary-button">
              Explore Our Services <span>→</span>
            </a>

            <a href="#about" className="outline-button">
              Discover ZK
            </a>
          </div>

          <div className="hero-trust">
            <span>✦</span>
            Education guidance for a world of possibilities.
          </div>
        </div>

        <div className="hero-image-area">
          <div className="hero-image">
            <div className="image-overlay" />
            <div className="image-caption">
              <span>YOUR FUTURE STARTS HERE</span>
              <h2>Think Beyond Borders.</h2>
              <p>Explore. Learn. Achieve.</p>
            </div>
          </div>

          <div className="floating-card">
            <span className="floating-icon">✦</span>
            <div>
              <strong>Global Opportunities</strong>
              <small>Explore your academic future</small>
            </div>
          </div>
        </div>
      </section>

      {/* INTRODUCTION */}
      <section className="intro-section" id="about">
        <div className="intro-heading">
          <span className="section-label">WELCOME TO ZK EDUCATIONAL COMPLEX</span>
          <h2>
            Building Pathways to
            <span> a Brighter Future.</span>
          </h2>
        </div>

        <div className="intro-content">
          <p>
            We believe education opens doors to new possibilities.
            Our mission is to help students explore academic
            opportunities, understand their options and make
            informed decisions about their future.
          </p>
          <a href="#contact" className="text-link">
            Get to Know Us <span>→</span>
          </a>
        </div>
      </section>

      {/* SERVICES */}
      <section className="services-section" id="services">
        <div className="section-top">
          <div>
            <span className="section-label">WHAT WE DO</span>
            <h2>Our Educational Services</h2>
            <p>
              Guidance and support to help you navigate your
              educational journey.
            </p>
          </div>

          <a href="#contact" className="text-link">
            Explore More <span>→</span>
          </a>
        </div>

        <div className="services-grid">
          {services.map((service) => (
            <article className="service-card" key={service.number}>
              <div className="service-card-top">
                <span className="service-icon">{service.icon}</span>
                <span className="service-number">{service.number}</span>
              </div>

              <h3>{service.title}</h3>
              <p>{service.description}</p>

              <a href="#contact" aria-label={`Ask about ${service.title}`}>
                Learn More <span>→</span>
              </a>
            </article>
          ))}
        </div>
      </section>

      {/* DESTINATIONS */}
      <section className="destinations-section" id="destinations">
        <div className="section-top">
          <div>
            <span className="section-label">EXPLORE THE WORLD</span>
            <h2>Where Could Your Education Take You?</h2>
            <p>
              Discover destinations and explore possible
              international academic pathways.
            </p>
          </div>
        </div>

        <div className="destination-grid">
          {destinations.map((destination) => (
            <article
              className="destination-card"
              key={destination.code}
            >
              <span className="destination-code">
                {destination.code}
              </span>
              <div>
                <span className="destination-label">
                  STUDY DESTINATION
                </span>
                <h3>{destination.name}</h3>
                <p>{destination.detail}</p>
              </div>
              <a href="#contact" aria-label={`Enquire about ${destination.name}`}>
                ↗
              </a>
            </article>
          ))}
        </div>

        <p className="destination-note">
          Destination listings are illustrative. University
          partnerships, admissions and scholarship availability
          will be verified before publication.
        </p>
      </section>

      {/* PROCESS */}
      <section className="process-section">
        <div className="process-heading">
          <span className="section-label">HOW WE WORK</span>
          <h2>Your Journey, Step by Step.</h2>
          <p>
            A clear process to help you explore your next
            educational opportunity.
          </p>
        </div>

        <div className="process-grid">
          {steps.map((step) => (
            <article className="process-card" key={step.number}>
              <span>{step.number}</span>
              <h3>{step.title}</h3>
              <p>{step.description}</p>
            </article>
          ))}
        </div>
      </section>

      {/* CALL TO ACTION */}
      <section className="cta-section" id="contact">
        <div className="cta-content">
          <span className="section-label">TAKE THE FIRST STEP</span>
          <h2>
            Your Future Has
            <span> No Borders.</span>
          </h2>
          <p>
            Start exploring your educational opportunities
            with ZK Educational Complex.
          </p>
          <a href="#services" className="cta-button">
            Explore Our Services <span>↗</span>
          </a>
        </div>
        <div className="cta-decoration">ZK</div>
      </section>

      {/* FOOTER */}
      <footer className="footer">
        <div className="footer-main">
          <div className="footer-brand">
            <a href="#" className="brand">
              <span className="brand-logo">ZK</span>
              <span className="brand-copy">
                <strong>ZK EDUCATIONAL COMPLEX</strong>
                <small>EDUCATION · OPPORTUNITIES · FUTURE</small>
              </span>
            </a>
            <p>
              Inspiring students to explore opportunities
              and pursue their educational ambitions.
            </p>
          </div>

          <div className="footer-links">
            <h4>Explore</h4>
            <a href="#about">About Us</a>
            <a href="#services">Our Services</a>
            <a href="#destinations">Study Destinations</a>
            <a href="#contact">Contact</a>
          </div>

          <div className="footer-links">
            <h4>Student Resources</h4>
            <a href="#services">Admissions Guidance</a>
            <a href="#destinations">Universities</a>
            <a href="#services">Scholarships</a>
            <a href="#contact">Consultation</a>
          </div>

          <div className="footer-links">
            <h4>Contact</h4>
            <p>Contact details will be published here.</p>
            <a href="#contact">Send an Enquiry →</a>
          </div>
        </div>

        <div className="footer-bottom">
          <p>
            © <Suspense fallback={null}><CurrentYear /></Suspense> ZK Educational Complex.
            All rights reserved.
          </p>
          <span>Education · Opportunities · Future</span>
        </div>
      </footer>
    </main>
  );
}
async function CurrentYear() {
  await io();

  return <>{new Date().getFullYear()}</>;
}