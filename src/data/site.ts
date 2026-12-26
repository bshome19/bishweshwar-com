export const SITE = {
  name: 'Bishweshwar Shome',
  title: 'Bishweshwar Shome, Senior Software Engineer (Go, Python)',
  description:
    'Bishweshwar Shome is a senior software engineer who builds backend systems in Go and Python, and the creator of RateShield, a rate limiter that keeps working when Redis goes down.',
  url: 'https://www.bishweshwar.com',
  email: 'bshome19@gmail.com',
  location: 'Bengaluru, India',
  social: {
    github: 'https://github.com/bshome19',
    linkedin: 'https://www.linkedin.com/in/bshome19/',
    medium: 'https://medium.com/@bshome19',
  },
  source: 'https://github.com/bshome19/bishweshwar-com',
} as const;

export const NAV = [
  { href: '/projects/', label: 'Projects' },
  { href: '/labs/', label: 'Labs' },
  { href: '/learn/', label: 'Learn' },
  { href: '/blog/', label: 'Blog' },
  { href: '/about/', label: 'About' },
  { href: '/resume/', label: 'Resume' },
  { href: '/contact/', label: 'Contact' },
] as const;
