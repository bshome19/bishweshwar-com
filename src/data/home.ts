import { LEARN_TRACKS } from './learnCurriculum';
import { HOME_SIMULATOR_PREVIEWS } from './profile';
import { SITE } from './site';

export const HOME_HERO = {
  statusBadge: 'Open to Senior Engineering Roles',
  experienceBadge: '7+ Years Backend & Distributed Systems',
  name: 'Bishweshwar Shome',
  roleTitle: 'Senior Software Engineer & Golang Developer',
  primaryCta: { href: '/projects', label: 'View Projects' },
  learnCta: { href: '/learn', label: 'Learn System Design ⚡' },
  resumeCta: { href: '/resume', label: 'Resume' },
};

export const HOME_LEARNING_HUB = {
  badges: [
    { text: 'SYSTEM DESIGN PLATFORM', variant: 'badge-purple' },
    { text: `${LEARN_TRACKS.length} TRACKS • 8 SIMULATORS`, variant: 'badge-cyan' },
    { text: 'HLD + LLD + AI ARCHITECTURE', variant: 'badge-amber' },
  ],
  title: 'Master System Design & Distributed Systems',
  description:
    'A comprehensive, interactive curriculum covering low-level computer architecture primitives, high-scale database sharding, consistency models (PACELC), distributed messaging, and agentic AI systems. Includes 8 isolated interactive simulators and an interactive interview mind map.',
  primaryCta: { href: '/learn', label: `Explore ${LEARN_TRACKS.length} Curriculum Tracks →` },
  secondaryCta: { href: '/learn/interview-map/', label: 'Interview Mind Map →' },
  playgroundCta: { href: '/learn/playground/', label: 'Interactive Simulators ⚡' },
  simulatorPreviews: HOME_SIMULATOR_PREVIEWS,
};

export const HOME_CTA = {
  badge: 'GET IN TOUCH',
  title: 'Interested in building resilient systems together?',
  description:
    "Whether you want to discuss backend architectures, rate limiting benchmarks, quantum algorithms, or engineering leadership opportunities, I'd welcome the conversation.",
  contactCta: { href: '/contact', label: 'Send a Message' },
  linkedinUrl: SITE.social.linkedin,
  email: SITE.email,
};
