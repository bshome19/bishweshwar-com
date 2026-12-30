/** Everything on the resume lives here. The home, about, experience and resume pages all read from it. */

export interface Job {
  company: string;
  via?: string;
  role: string;
  start: string;
  end: string;
  /** One line for the home page. */
  summary: string;
  highlights: string[];
}

export const SUMMARY =
  'Senior software engineer with 6+ years of experience in Go and Python. Built load balancer control-plane services for IBM Cloud VPC and cloud infrastructure APIs at F5. Creator of RateShield, an open-source Go rate limiter that keeps working when Redis goes down.';

export const WORK_LOCATION = 'Bengaluru, India';

export const JOBS: Job[] = [
  {
    company: 'F5 Networks Innovation Private Limited',
    role: 'SDE III',
    start: 'Feb 2026',
    end: 'Sept 2026',
    summary: 'Go APIs and microservices for cloud infrastructure, and AI-assisted test generation for merge requests.',
    highlights: [
      'Built production Go APIs and microservices for cloud infrastructure services, keeping API contracts backward compatible under high concurrency.',
      'Prevented cascading state corruption by adding dependency validation and guarded update and delete operations across core API endpoints.',
      'Designed resilient request flows between services and standardized their error handling, improving API reliability and observability.',
      'Built an AI-assisted merge request workflow that finds changed lines without test coverage and generates unit tests for them.',
    ],
  },
  {
    company: 'IBM',
    via: 'Abacus Staffing and Services',
    role: 'Sr. Golang Developer',
    start: 'Oct 2024',
    end: 'Nov 2025',
    summary:
      'Control-plane services for the IBM Cloud VPC overlay network, including bare metal support in load balancers.',
    highlights: [
      'Built Go control-plane services for the IBM Cloud VPC overlay network, supporting Load Balancer for VPC and Virtual Private Endpoints.',
      'Designed and shipped bare metal server support for Private Path and Software-Defined Network Load Balancers, which previously supported only virtual servers.',
      'Built target validation and backward-compatible API extensions for pools mixing bare metal and virtual servers, so the rollout did not affect existing VPC customers.',
      'Investigated and fixed distributed networking and reliability defects, improving control-plane fault tolerance and production observability.',
    ],
  },
  {
    company: 'HCL Technologies',
    via: 'Pinaki Softcon Pvt. Ltd.',
    role: 'Sr. Golang Developer',
    start: 'Jan 2024',
    end: 'Oct 2024',
    summary: 'REST and gRPC services for IT asset management.',
    highlights: [
      'Built REST APIs for IT asset management in Go with the Goa framework, storing data in MySQL.',
      'Streamlined backend services using gRPC and managed AWS infrastructure with Terraform.',
    ],
  },
  {
    company: 'Prescience Insilico Pvt. Ltd.',
    role: 'Software Developer',
    start: 'Jan 2022',
    end: 'Sept 2023',
    summary: 'Python applications for drug design and materials simulation.',
    highlights: [
      'Reduced Docker image size by 56% and automated complex workflows for high-throughput drug design and materials simulation applications in Python.',
      'Cut PrinS3 startup time by around 50% using Python, Bash and Docker.',
      'Led development of the Data Connector, improving data integration and overall PrinS3 performance.',
      'Developed a materials simulation tool from scratch using Python, PyQt, NumPy, Pandas and Scikit-learn.',
    ],
  },
  {
    company: 'Hamac Computech Solutions',
    role: 'Software Developer',
    start: 'July 2019',
    end: 'Dec 2021',
    summary: 'Backend APIs for e-commerce and other applications.',
    highlights: [
      'Built APIs for e-commerce and other applications using Go, Python and MongoDB, and led backend work across multiple projects.',
    ],
  },
];

export const RESUME_PROJECTS = [
  {
    title: 'RateShield, a rate limiter for Go',
    period: 'July 2026 – Present',
    href: '/projects/rateshield/',
    points: [
      'Shares limits between servers through atomic Redis Lua scripts. A circuit breaker keeps limiting from memory when Redis fails.',
      'Takes about 60 ns a check across many keys with zero allocations, using a 64-shard in-memory store.',
      'Ships middleware for net/http, Gin, Fiber, Echo and Chi, with 93% test coverage.',
    ],
  },
  {
    title: 'Quantum genetic algorithm for the knapsack problem',
    href: '/projects/quantum-knapsack-optimizer/',
    points: ['Solves the 0-1 knapsack problem by combining ideas from quantum computing with evolutionary search.'],
  },
];

export const SKILLS = [
  { title: 'Languages', items: ['Go', 'Python', 'SQL', 'Bash', 'Rust', 'C', 'C++', 'Java'] },
  { title: 'Backend', items: ['REST', 'gRPC', 'Microservices', 'Gin', 'Fiber', 'Chi', 'Goa', 'Flask'] },
  { title: 'Databases', items: ['Redis', 'MySQL', 'PostgreSQL', 'MongoDB', 'Supabase'] },
  { title: 'Cloud and DevOps', items: ['AWS', 'GCP', 'IBM Cloud', 'Docker', 'Kubernetes', 'Terraform', 'Git'] },
  { title: 'AI', items: ['LLMs', 'Agentic AI', 'AI-assisted development (Claude, Copilot, Gemini)'] },
];

export const EDUCATION = [
  {
    degree: 'Master of Computer Science',
    school: 'Visva-Bharati University',
    period: '2017 – 2019',
    coursework: [
      'Distributed Systems',
      'Advanced Data Structures',
      'Cryptography and Network Security',
      'Artificial Intelligence',
      'Quantum Computing',
    ],
  },
  { degree: 'Bachelor of Computer Science', school: 'Visva-Bharati University', period: '2014 – 2017' },
];

export const INTERESTS = ['Rust', 'Quantum computing', 'Technical writing', 'Chess', 'Trekking', 'Photography'];
