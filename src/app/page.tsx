import Link from "next/link";
import { redirect } from "next/navigation";
import { ensureSeeded } from "@/db/seed";
import { getSessionUser } from "@/lib/auth";
import { isDemoMode } from "@/lib/demo-mode";
import { DEMO_ADMIN_EMAIL, DEMO_PASSWORD, DEMO_STUDENT_COUNT, DEMO_STUDENT_EMAIL } from "@/lib/demo-credentials";
import { GUEST_TRIAL_DAYS, REGISTERED_TRIAL_DAYS } from "@/lib/trial";
import { StartGuestTrial } from "@/components/trial-actions";

export const dynamic = "force-dynamic";

const FEATURES = [
  {
    number: "01",
    title: "Know what needs doing",
    body: "Keep every assignment, deadline and course in one place. Priorities and progress make the next step easier to see.",
    detail: "Assignments · courses · due dates",
  },
  {
    number: "02",
    title: "Make your notes work harder",
    body: "Turn lecture notes into a clear summary, key concepts and useful lesson links, all connected to the material you already have.",
    detail: "Summaries · key points · resources",
  },
  {
    number: "03",
    title: "Practise before the pressure",
    body: "Build a practice test from your own notes, check your understanding and review feedback while there is still time.",
    detail: "Recall · practice · feedback",
  },
  {
    number: "04",
    title: "Stay on top of the details",
    body: "Get a clearer picture of upcoming work, study progress and reminders without juggling another collection of tabs.",
    detail: "Progress · reminders · overview",
  },
];

const ASSIGNMENTS = [
  { course: "CS 301", title: "Normalisation problem set", due: "Today, 4:00 PM", progress: 68, color: "violet" },
  { course: "MATH 152", title: "Integration techniques", due: "Tomorrow", progress: 42, color: "amber" },
  { course: "BIO 120", title: "Cell cycle reflection", due: "Friday", progress: 82, color: "green" },
];

export default async function LandingPage() {
  await ensureSeeded();
  const demo = isDemoMode();
  const user = await getSessionUser();
  if (user) redirect("/dashboard");

  return (
    <main className="landing-page">
      <header className="landing-header">
        <Link className="landing-brand" href="/" aria-label="StudyForge home">
          <span className="landing-brand-mark" aria-hidden="true">s</span>
          <span>studyforge<span className="landing-brand-period">.</span></span>
        </Link>
        <nav className="landing-nav" aria-label="Main navigation">
          <a href="#how-it-works">How it works</a>
          <a href="#features">What you can do</a>
          <Link className="landing-sign-in" href="/login">Sign in</Link>
          <Link className="landing-nav-cta" href="/register">Get started <span aria-hidden="true">↗</span></Link>
        </nav>
      </header>

      <section className="landing-hero" aria-labelledby="hero-title">
        <div className="landing-hero-copy">
          <p className="landing-eyebrow"><span className="landing-status-dot" /> A little more clarity for your semester</p>
          <h1 id="hero-title">
            Make room for<br />
            <span>the learning.</span>
          </h1>
          <p className="landing-hero-description">
            Deadlines, lecture notes and revision all have a place. StudyForge helps you bring the pieces of student life
            together, so you can spend less time getting organised and more time understanding.
          </p>
          <div className="landing-actions">
            <Link className="landing-button landing-button-dark" href="/register">
              Start your {REGISTERED_TRIAL_DAYS}-day free trial <span aria-hidden="true">↗</span>
            </Link>
            <StartGuestTrial
              className="landing-button landing-button-light"
              label={`Try it for ${GUEST_TRIAL_DAYS} days`}
            />
          </div>
          <p className="landing-reassurance">
            No card required <span aria-hidden="true">·</span> Every feature included <span aria-hidden="true">·</span>{" "}
            <Link href="/trial">How the trial works</Link>
          </p>
          <div className="landing-hero-footnote">
            <span className="landing-footnote-line" />
            <p>A thoughtful workspace for the work behind the grade.</p>
          </div>
        </div>

        <div className="landing-preview-wrap" aria-label="Preview of a student assignment dashboard">
          <div className="landing-preview-orbit landing-orbit-one" />
          <div className="landing-preview-orbit landing-orbit-two" />
          <div className="landing-preview">
            <div className="landing-preview-topbar">
              <div className="landing-window-dots" aria-hidden="true"><i /><i /><i /></div>
              <span>your week, at a glance</span>
              <span className="landing-avatar" aria-hidden="true">A</span>
            </div>
            <div className="landing-preview-body">
              <div className="landing-preview-heading">
                <div>
                  <p className="landing-preview-date">MONDAY, OCTOBER 26</p>
                  <h2>Good morning, Avery</h2>
                  <p>Here&apos;s what your week is looking like.</p>
                </div>
                <span className="landing-week-pill">Week 08</span>
              </div>

              <div className="landing-week-stats">
                <div><span>On your plate</span><strong>06 <small>tasks</small></strong></div>
                <div><span>Already moving</span><strong>04 <small>in progress</small></strong></div>
                <div className="landing-stat-highlight"><span>Coursework done</span><strong>68<small>%</small></strong></div>
              </div>

              <div className="landing-assignment-heading">
                <strong>Coming up</strong>
                <span>This week <span aria-hidden="true">⌄</span></span>
              </div>
              <div className="landing-assignment-list">
                {ASSIGNMENTS.map((assignment) => (
                  <article className="landing-assignment" key={assignment.title}>
                    <span className={`landing-course-mark course-${assignment.color}`} aria-hidden="true">
                      {assignment.course.slice(0, 1)}
                    </span>
                    <div className="landing-assignment-copy">
                      <span>{assignment.course} <i>·</i> {assignment.due}</span>
                      <strong>{assignment.title}</strong>
                      <span className="landing-progress-track">
                        <i className={`progress-${assignment.color}`} style={{ width: `${assignment.progress}%` }} />
                      </span>
                    </div>
                    <span className="landing-assignment-percent">{assignment.progress}%</span>
                  </article>
                ))}
              </div>
              <div className="landing-preview-bottom">
                <span className="landing-bottom-icon" aria-hidden="true">↗</span>
                <p><strong>A steady start.</strong> Your week is taking shape.</p>
                <span aria-hidden="true">→</span>
              </div>
            </div>
          </div>
          <div className="landing-note-float">
            <span className="landing-note-icon" aria-hidden="true">✳</span>
            <div><strong>Notes into practice</strong><span>One small step at a time.</span></div>
          </div>
        </div>
      </section>

      <section className="landing-trust-strip" aria-label="Trial details">
        <p>Start your way</p>
        <span><strong>{REGISTERED_TRIAL_DAYS} days</strong> when you create an account</span>
        <i />
        <span><strong>{GUEST_TRIAL_DAYS} days</strong> without signing up</span>
        <i />
        <span><strong>All features</strong> included from day one</span>
      </section>

      <section className="landing-workflow" id="how-it-works" aria-labelledby="workflow-title">
        <div className="landing-section-intro">
          <p className="landing-eyebrow">A more connected way to study</p>
          <h2 id="workflow-title">From “what’s due?”<br />to “I’ve got this.”</h2>
          <p>One useful rhythm for all the different parts of learning.</p>
        </div>
        <div className="landing-steps">
          <article className="landing-step">
            <span className="landing-step-number">01 <i /></span>
            <h3>Get it out of your head</h3>
            <p>Collect assignments, course details and due dates in a workspace that makes the week easier to read.</p>
            <span className="landing-step-caption">PLAN WITH A CLEAR HEAD</span>
          </article>
          <article className="landing-step">
            <span className="landing-step-number">02 <i /></span>
            <h3>Work with what you know</h3>
            <p>Bring your lecture notes in. Find the main ideas, make a concise summary and discover what to revisit.</p>
            <span className="landing-step-caption">MAKE SENSE OF YOUR NOTES</span>
          </article>
          <article className="landing-step">
            <span className="landing-step-number">03 <i /></span>
            <h3>Find out what sticks</h3>
            <p>Turn your own material into practice questions, check your recall and give tricky ideas another look.</p>
            <span className="landing-step-caption">BUILD CONFIDENCE THROUGH PRACTICE</span>
          </article>
        </div>
      </section>

      <section className="landing-features" id="features" aria-labelledby="features-title">
        <div className="landing-features-heading">
          <div>
            <p className="landing-eyebrow">The everyday essentials</p>
            <h2 id="features-title">Less app-hopping.<br /><span>More forward motion.</span></h2>
          </div>
          <p>Designed around the way a semester actually unfolds: plan the work, understand the material, and come back to it.</p>
        </div>
        <div className="landing-feature-grid">
          {FEATURES.map((feature) => (
            <article className="landing-feature" key={feature.number}>
              <span className="landing-feature-number">{feature.number}</span>
              <div>
                <h3>{feature.title}</h3>
                <p>{feature.body}</p>
                <span className="landing-feature-detail">{feature.detail} <span aria-hidden="true">↗</span></span>
              </div>
            </article>
          ))}
        </div>
      </section>

      <section className="landing-cta" aria-labelledby="cta-title">
        <div className="landing-cta-decoration" aria-hidden="true">s.</div>
        <p className="landing-eyebrow">Start where you are</p>
        <h2 id="cta-title">Your next clear step<br />starts here.</h2>
        <p>Bring your courses, your notes and your next deadline. We&apos;ll help you take it from there.</p>
        <div className="landing-actions landing-cta-actions">
          <Link className="landing-button landing-button-paper" href="/register">
            Create your account <span aria-hidden="true">↗</span>
          </Link>
          <StartGuestTrial
            className="landing-button landing-button-outline"
            label={`Try ${GUEST_TRIAL_DAYS} days without signing up`}
          />
        </div>
        <Link className="landing-cta-trial-link" href="/trial">Compare trial options</Link>
      </section>

      <footer className="landing-footer">
        <Link className="landing-brand" href="/" aria-label="StudyForge home">
          <span className="landing-brand-mark" aria-hidden="true">s</span>
          <span>studyforge<span className="landing-brand-period">.</span></span>
        </Link>
        <p>Make space for the learning.</p>
        <div className="landing-footer-links">
          {demo ? <Link href="/login?demo=1">Explore the demo</Link> : null}
          <Link href="/login">Sign in</Link>
          <Link href="/register">Get started</Link>
        </div>
        {demo ? (
          <details className="landing-demo-details">
            <summary>Demo account access</summary>
            <p>Student: <strong>{DEMO_STUDENT_EMAIL}</strong> · Password: <strong>{DEMO_PASSWORD}</strong></p>
            <p>{DEMO_STUDENT_COUNT - 1} additional demo students · Admin: <strong>{DEMO_ADMIN_EMAIL}</strong></p>
          </details>
        ) : null}
        <span className="landing-copyright">© {new Date().getFullYear()} StudyForge</span>
      </footer>
    </main>
  );
}
