import React, { useState, useEffect, useRef, lazy, Suspense } from 'react';
import { LazyMotion, domAnimation, m, useReducedMotion } from 'framer-motion';
import { ArrowRight } from 'lucide-react';
import CaseStudy from './components/CaseStudy';
import ThemeToggle from './components/ThemeToggle';
import FramerButton from './components/FramerButton';
import IdentityGraph from './components/IdentityGraph';
import SystemsStrip from './components/SystemsStrip';
import AuditLog from './components/AuditLog';
import MobileDock from './components/MobileDock';
import CopyEmailButton from './components/CopyEmailButton';
import { audit } from './lib/audit';
import { useMediaQuery } from './lib/useMediaQuery';
import {
  sectionCopy,
  capabilities,
  planLines,
  planAriaLabel,
  projects,
  contactEmail,
  contactMailto,
} from './content/portfolio';

/* The resume dialog (and Radix with it) loads off the critical path: the
   browser fetches it once idle, so the first open is still instant. */
const loadResumeDialog = () => import('./components/ResumeDialog');
const preloadResumeDialog = () => {
  loadResumeDialog().catch(() => {});
};
// A tab left open across a deploy can ask for a chunk that no longer exists.
// Fall back to the PDF itself instead of unmounting the whole page.
const ResumeDialog = lazy(() =>
  loadResumeDialog().catch(() => {
    window.location.assign('/resume.pdf');
    return { default: () => null };
  })
);

const IconArrow = () => <ArrowRight size={14} strokeWidth={2} aria-hidden="true" />;

const Eyebrow = ({ label }) => (
  <div className="eyebrow">
    <span>{label}</span>
  </div>
);

/* One name per section: the nav item, the eyebrow, and the hash all agree. */
const NAV_SECTIONS = [
  { id: 'about',        label: 'about',        eyebrow: 'IDENTITY & ACCESS MANAGEMENT' },
  { id: 'capabilities', label: 'capabilities', eyebrow: 'CAPABILITIES' },
  { id: 'plan',         label: 'the plan',     eyebrow: 'THE PLAN' },
  { id: 'building',     label: 'building',     eyebrow: 'BUILDING NOW' },
];
const eyebrowFor = (id) => NAV_SECTIONS.find((s) => s.id === id).eyebrow;

/* A plan line is `statement` plus, optionally, a `# comment` after a run of
   two or more spaces. Splitting them lets phones drop the comment to its
   own line while desktop keeps the aligned column. */
const splitPlanLine = (text) => {
  const i = text.search(/\s{2,}#\s/);
  return i === -1 ? [text, null] : [text.slice(0, i), text.slice(i)];
};

const faderVariants = (shouldReduceMotion) => shouldReduceMotion ? {
  hidden: { opacity: 1, y: 0 },
  visible: { opacity: 1, y: 0, transition: { duration: 0.01 } }
} : {
  hidden: { opacity: 0, y: 15 },
  visible: {
    opacity: 1,
    y: 0,
    transition: {
      duration: 0.6,
      ease: [0.165, 0.84, 0.44, 1],
    }
  }
};

const staggerContainer = (shouldReduceMotion) => ({
  hidden: {},
  visible: {
    transition: {
      staggerChildren: shouldReduceMotion ? 0.01 : 0.08,
    }
  }
});

/* Plan lines print like terminal output: quick per-line stagger. */
const planLineVariants = (shouldReduceMotion) => shouldReduceMotion ? {
  hidden: { opacity: 1 },
  visible: { opacity: 1, transition: { duration: 0.01 } }
} : {
  hidden: { opacity: 0 },
  visible: { opacity: 1, transition: { duration: 0.18, ease: 'linear' } }
};

const planContainer = (shouldReduceMotion) => ({
  hidden: {},
  visible: {
    transition: {
      staggerChildren: shouldReduceMotion ? 0.01 : 0.14,
    }
  }
});

const Section = ({ id, labelledBy, className = '', shouldReduceMotion, children }) => (
  <m.section
    id={id}
    className={`section ${className}`}
    aria-labelledby={labelledBy}
    variants={staggerContainer(shouldReduceMotion)}
    initial="hidden"
    whileInView="visible"
    viewport={{ once: true, margin: "-10%" }}
  >
    <m.div variants={faderVariants(shouldReduceMotion)}>
      <Eyebrow label={eyebrowFor(id)} />
    </m.div>
    {children}
  </m.section>
);

const App = () => {
  const [activeSection, setActiveSection] = useState('about');
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const [resumeOpen, setResumeOpen] = useState(false);
  // Stays true after the first open so Radix can run its close transition.
  const [resumeMounted, setResumeMounted] = useState(false);
  const [live, setLive] = useState(false);
  const [ctaOnScreen, setCtaOnScreen] = useState(true);
  const shouldReduceMotion = useReducedMotion();
  // Phones get a plain hero; the access fabric is desktop only. SSR renders
  // desktop, and CSS hides the fabric below 768px until the client corrects.
  const phone = useMediaQuery('(max-width: 768px)');
  const lastViewed = useRef(null);
  const sessionIssued = useRef(false);
  const ctaRef = useRef(null);
  // Whatever opened the resume dialog, so focus can go back to it on close.
  const resumeOpener = useRef(null);
  const heroResumeRef = useRef(null);

  // The fabric draws in once the page has painted.
  useEffect(() => {
    const id = setTimeout(() => setLive(true), 220);
    return () => clearTimeout(id);
  }, []);

  // Fetch the resume dialog once the browser is idle. Covers every way in,
  // including the mobile dock, where there is no hover to preload on.
  useEffect(() => {
    if ('requestIdleCallback' in window) {
      const id = window.requestIdleCallback(preloadResumeDialog);
      return () => window.cancelIdleCallback(id);
    }
    const id = setTimeout(preloadResumeDialog, 1500);
    return () => clearTimeout(id);
  }, []);

  // The docked bar takes over as soon as the hero CTAs start to leave the
  // viewport: "on screen" means most of the row is still visible, not a
  // last sliver, so the dock arrives the moment the buttons go.
  useEffect(() => {
    const el = ctaRef.current;
    if (!el) return;
    const obs = new IntersectionObserver(
      ([entry]) => setCtaOnScreen(entry.isIntersecting && entry.intersectionRatio >= 0.6),
      { threshold: [0, 0.6, 1] }
    );
    obs.observe(el);
    return () => obs.disconnect();
  }, []);

  // The visitor's reading session: read-only, no login, lives in this tab.
  useEffect(() => {
    if (sessionIssued.current) return;
    sessionIssued.current = true;
    audit('session.issued', 'read-only · this tab');
  }, []);

  // Sync active nav item to scroll position; log each section entered.
  // One observer watches every section; entries arrive in observe order, the
  // same order the old per-section observers fired in.
  useEffect(() => {
    const obs = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue;
          const { id } = entry.target;
          setActiveSection(id);
          if (lastViewed.current !== id) {
            lastViewed.current = id;
            audit('section.viewed', `#${id}`);
          }
        }
      },
      { rootMargin: '-15% 0px -25% 0px', threshold: 0 }
    );
    NAV_SECTIONS.forEach(({ id }) => {
      const el = document.getElementById(id);
      if (el) obs.observe(el);
    });
    return () => obs.disconnect();
  }, []);

  const scrollToSection = (sectionId) => {
    setActiveSection(sectionId);
    setIsMenuOpen(false);
    const element = document.getElementById(sectionId);
    if (element) {
      element.scrollIntoView({ behavior: 'smooth', block: 'start' });
      if (typeof window !== 'undefined' && window.history?.replaceState) {
        window.history.replaceState(null, '', `#${sectionId}`);
      }
    }
  };

  useEffect(() => {
    const onKey = (e) => {
      if (e.key === 'Escape' && isMenuOpen) setIsMenuOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isMenuOpen]);

  useEffect(() => {
    const hash = window.location.hash.slice(1);
    if (!hash) return;
    const valid = NAV_SECTIONS.some(s => s.id === hash);
    if (!valid) return;
    const el = document.getElementById(hash);
    if (el) {
      requestAnimationFrame(() => {
        setActiveSection(hash);
        el.scrollIntoView({ block: 'start' });
      });
    }
  }, []);

  // The clicked control, not just document.activeElement: Safari does not
  // focus buttons or links on click, so activeElement would be <body>.
  const openResume = (e) => {
    resumeOpener.current = e?.currentTarget ?? document.activeElement;
    audit('resume.opened', '/resume.pdf');
    setResumeMounted(true);
    setResumeOpen(true);
  };

  // Radix sends focus back to a Dialog.Trigger on close, and this dialog has
  // none, so focus would drop to <body> (WCAG 2.4.3). Return it to the
  // opener, or to the hero Resume link when the opener is gone or hidden:
  // the mobile dock can stay hidden, and is display:none on desktop widths.
  const restoreResumeFocus = (event) => {
    event.preventDefault();
    const opener = resumeOpener.current;
    resumeOpener.current = null;
    const usable =
      opener instanceof HTMLElement &&
      opener !== document.body &&
      opener.isConnected &&
      !opener.closest('[aria-hidden="true"], [inert]');
    if (usable) {
      opener.focus();
      if (document.activeElement === opener) return;
    }
    heroResumeRef.current?.focus();
  };

  const followed = (name) => () => audit('link.followed', name);

  const year = new Date().getFullYear();
  const fade = faderVariants(shouldReduceMotion);

  return (
    <LazyMotion features={domAnimation} strict>
      <a href="#main" className="skip-link">Skip to content</a>

      {/* Papel picado stripe · identity mark, matches the favicon, once at the very top */}
      <div className="papel-band" role="presentation" aria-hidden="true">
        <span style={{ background: '#E6376A' }} />
        <span style={{ background: '#1E4FA6' }} />
        <span style={{ background: '#D6A03B' }} />
        <span style={{ background: '#C25425' }} />
        <span style={{ background: '#4A7F5C' }} />
        <span style={{ background: '#1F3F8C' }} />
        <span style={{ background: '#1B1208' }} />
      </div>

      {/* Masthead · the reading session: what this is, what got logged */}
      <aside className="masthead" aria-label="Reading session">
        <div className="masthead-session">
          <span className="masthead-dot" aria-hidden="true">●</span>
          <span>read-only</span>
          <span className="masthead-user">no login · this tab</span>
        </div>
        <div className="masthead-controls">
          <AuditLog />
        </div>
      </aside>

      {/* Navigation */}
      <header className="nav-shell">
        <nav className="nav-row" aria-label="Main navigation">
          <button
            className="wordmark"
            onClick={() => scrollToSection('about')}
            aria-label="mannyflo, return to top"
          >
            mannyflo<span className="wordmark-dot">.</span>
          </button>

          <div className="nav-actions">
            <div className="nav-desktop">
              {NAV_SECTIONS.map(({ id, label }) => (
                <button
                  key={id}
                  className={`nav-item ${activeSection === id ? 'active' : ''}`}
                  onClick={() => scrollToSection(id)}
                  aria-current={activeSection === id ? 'page' : undefined}
                >
                  {label}
                </button>
              ))}
            </div>

            <ThemeToggle />

            <button
              className={`hamburger ${isMenuOpen ? 'open' : ''}`}
              onClick={() => setIsMenuOpen(o => !o)}
              aria-label={isMenuOpen ? 'Close menu' : 'Open menu'}
              aria-expanded={isMenuOpen}
              aria-controls="mobile-nav"
            >
              <span /><span /><span />
            </button>
          </div>
        </nav>
        <div className="nav-progress" aria-hidden="true" />
      </header>

      {/* Mobile nav drawer */}
      <div
        className={`nav-scrim ${isMenuOpen ? 'open' : ''}`}
        onClick={() => setIsMenuOpen(false)}
        aria-hidden="true"
      />
      <nav
        id="mobile-nav"
        className={`nav-mobile ${isMenuOpen ? 'open' : ''}`}
        aria-label="Menu"
        aria-hidden={!isMenuOpen}
        inert={!isMenuOpen}
      >
        {NAV_SECTIONS.map(({ id, label }) => (
          <button
            key={id}
            className={`nav-item ${activeSection === id ? 'active' : ''}`}
            onClick={() => scrollToSection(id)}
            tabIndex={isMenuOpen ? 0 : -1}
            aria-current={activeSection === id ? 'page' : undefined}
          >
            {label}
          </button>
        ))}
        {/* On phones the masthead is hidden; the session line and log live here. */}
        <div className="nav-mobile-tools">
          <span className="nav-mobile-session"><span className="masthead-dot" aria-hidden="true">●</span> read-only · this tab</span>
          <AuditLog />
        </div>
      </nav>

      <main id="main">
        {/* Hero / About. No entrance animation: the prerendered hero is
            already painted, and fading it out on hydrate would hide the
            first paint. The first paint is the page. */}
        <m.section
          id="about"
          className="hero"
          aria-labelledby="hero-name"
          variants={staggerContainer(shouldReduceMotion)}
          initial={false}
          animate="visible"
        >
          <div className="hero-grid">
            <m.div className="hero-text-block" variants={staggerContainer(shouldReduceMotion)}>
              <m.div variants={fade}>
                <Eyebrow label={eyebrowFor('about')} />
              </m.div>

              <div className="hero-id">
                {/* Always in the markup so the phone layout is right before
                    hydration; CSS shows it only under 768px. */}
                <m.img
                  src="/portrait-152.webp"
                  alt="Portrait of Manny Flores"
                  className="hero-portrait"
                  width="152"
                  height="152"
                  loading="eager"
                  decoding="async"
                  variants={fade}
                />
                <div>
                  <m.h1 id="hero-name" className="hero-name" variants={fade}>
                    Manny Flores
                  </m.h1>
                  <m.p className="hero-role" variants={fade}>
                    Senior Systems Engineer · Corporate Systems Lead, Robinhood
                  </m.p>
                </div>
              </div>

              <m.p className="hero-lede" variants={fade}>
                Workforce identity is what I do: exactly the access the work needs,
                and nothing that outlives it. I build it as code in Terraform, so it
                isn't tied to one vendor. Ten years in fintech and healthcare on Okta,
                Entra ID, and Google: SSO and SCIM, joiner-mover-leaver automation,
                governance and audit, and six acquired companies folded onto one
                standard. The question never changes:{' '}
                <span className="accent">who, or what, is asking, what may it do, and can I prove it later</span>.
              </m.p>
              {/* Paper has no buttons: printed copies carry the contact
                  details as text. Hidden on screen and from AT. */}
              <p className="print-only print-contact">
                {contactEmail} · linkedin.com/in/mannyflores11 · github.com/tunnelslug · www.mannyflo.com
              </p>
            </m.div>

            <m.div ref={ctaRef} className="hero-cta-row" variants={fade}>
              <FramerButton
                ref={heroResumeRef}
                href="/resume.pdf"
                onClick={(e) => { e.preventDefault(); openResume(e); }}
              >
                Resume <IconArrow />
              </FramerButton>
              <CopyEmailButton />
              <FramerButton
                href="https://linkedin.com/in/mannyflores11"
                target="_blank"
                rel="noopener noreferrer"
                variant="ghost"
                onClick={followed('linkedin')}
              >
                LinkedIn
              </FramerButton>
              <FramerButton
                href="https://github.com/tunnelslug"
                target="_blank"
                rel="noopener noreferrer"
                variant="ghost"
                onClick={followed('github')}
              >
                GitHub
              </FramerButton>
              <FramerButton
                href="https://x.com/Mannyflo"
                target="_blank"
                rel="noopener noreferrer"
                variant="ghost"
                onClick={followed('x')}
              >
                X
              </FramerButton>
              {/* Phones fit four ghosts in one row, so the label shortens there. */}
              <FramerButton href={contactMailto} variant="ghost" onClick={followed('mailto')}>
                <span className="cta-label-long">Get in Touch</span>
                <span className="cta-label-short">Email</span>
              </FramerButton>
            </m.div>

            {/* Under the actions on a phone, this says what follows. Always in
                the markup (CSS shows it under 769px) so the systems strip
                below it is already in place before hydration. */}
            <m.nav className="hero-next" aria-label="Sections below" variants={fade}>
              <span className="hero-next-arrow" aria-hidden="true">↓</span>
              {NAV_SECTIONS.filter((s) => s.id !== 'about').map((s, i) => (
                <React.Fragment key={s.id}>
                  {i > 0 && <span className="hero-next-sep" aria-hidden="true">·</span>}
                  <button type="button" className="hero-next-item" onClick={() => scrollToSection(s.id)}>
                    {s.label}
                  </button>
                </React.Fragment>
              ))}
            </m.nav>

            {/* The access fabric for phones: same systems, no SVG, no motion. */}
            <SystemsStrip />

            {!phone && (
              <m.figure className="hero-fabric" variants={fade}>
                <IdentityGraph live={live} />
              </m.figure>
            )}
          </div>
        </m.section>

        {/* Capabilities · what he can own, and the tools it takes */}
        <Section id="capabilities" labelledBy="capabilities-h" shouldReduceMotion={shouldReduceMotion}>
          <m.h2 id="capabilities-h" className="section-headline" variants={fade}>
            {sectionCopy.capabilities.headline}
          </m.h2>
          <m.p className="section-lede" variants={fade}>
            {sectionCopy.capabilities.lede}
          </m.p>

          <m.div className="cap-list" variants={staggerContainer(shouldReduceMotion)}>
            {capabilities.map((item, i) => (
              <m.div key={item.title} className="cap-row" variants={fade}>
                <span className="cap-num" aria-hidden="true">{String(i + 1).padStart(2, '0')}</span>
                <h3 className="cap-title">{item.title}</h3>
                <div className="cap-body">
                  <p>{item.desc}</p>
                  <ul className="cap-tools" aria-label="Tools">
                    {item.tools.map((tool) => (
                      <li key={tool} className="chip">{tool}</li>
                    ))}
                  </ul>
                  {item.repo && (
                    <div className="cap-repo">
                      <span className="cap-repo-key">okta as terraform · public</span>
                      <a
                        href={item.repo.href}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={followed(item.repo.label)}
                      >
                        {item.repo.label}
                        <span aria-hidden="true"> ↗</span>
                      </a>
                    </div>
                  )}
                </div>
                <span className={`pill pill--${item.state}`}>{item.state}</span>
              </m.div>
            ))}
          </m.div>
        </Section>

        {/* Plan · career as a plan diff */}
        <Section id="plan" labelledBy="plan-h" shouldReduceMotion={shouldReduceMotion}>
          <m.h2 id="plan-h" className="section-headline" variants={fade}>
            {sectionCopy.plan.headline}
          </m.h2>
          <m.p className="section-lede" variants={fade}>
            {sectionCopy.plan.lede}
            <button className="lede-link" onClick={openResume}>resume</button>.
          </m.p>

          <m.div className="plan-block" variants={planContainer(shouldReduceMotion)}>
            <div className="plan-titlebar" aria-hidden="true">
              <span>terraform plan</span>
              <span className="plan-titlebar-right">career/manny-flores</span>
            </div>
            <div
              className="plan-lines"
              role="img"
              tabIndex={0}
              aria-label={planAriaLabel}
            >
              {planLines.map((line) => {
                const [statement, comment] = splitPlanLine(line.text);
                return (
                  <m.div
                    key={line.text}
                    className={`plan-line plan-line--${line.type}`}
                    aria-hidden="true"
                    variants={planLineVariants(shouldReduceMotion)}
                  >
                    <span className="plan-line-text">
                      {statement}
                      {comment && <span className="plan-comment">{comment}</span>}
                    </span>
                  </m.div>
                );
              })}
            </div>
          </m.div>
        </Section>

        {/* Building now · each with its artifact or shape */}
        <Section id="building" labelledBy="building-h" shouldReduceMotion={shouldReduceMotion}>
          <m.h2 id="building-h" className="section-headline" variants={fade}>
            {sectionCopy.building.headline}
          </m.h2>
          <m.p className="section-lede" variants={fade}>
            {sectionCopy.building.lede}
          </m.p>

          <m.div className="case-list" variants={staggerContainer(shouldReduceMotion)}>
            {projects.map((project) => (
              <m.div key={project.title} variants={fade}>
                <CaseStudy
                  title={project.title}
                  status={project.status}
                  description={project.desc}
                  tags={project.tags}
                  proof={project.proof}
                  onFollow={followed}
                />
              </m.div>
            ))}
          </m.div>
        </Section>

      </main>

      {/* Footer */}
      <footer className="colophon" aria-label="Site footer">
        <div className="colophon-meta">
          <span>© {year} Manny Flores · SF Bay Area</span>
          <span className="tabular">exit 0</span>
        </div>
      </footer>

      <MobileDock
        visible={!ctaOnScreen && !resumeOpen && !isMenuOpen}
        onResume={openResume}
        onFollow={followed}
      />

      {resumeMounted && (
        <Suspense fallback={null}>
          <ResumeDialog
            open={resumeOpen}
            onOpenChange={setResumeOpen}
            onCloseAutoFocus={restoreResumeFocus}
          />
        </Suspense>
      )}
    </LazyMotion>
  );
};

export default App;
