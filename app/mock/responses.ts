/**
 * MOCK coach responses for building Lane C against the contract before Lane B's real API is
 * contract-shaped. Nothing here calls the model or the database — it keyword-routes a message
 * to a branch and returns hand-written, contract-shaped sample data so every state can be
 * rendered and walked. All content is ILLUSTRATIVE (marked below), not live O*NET data.
 *
 * When Lane B returns the real contract, flip `USE_MOCK` in `Chat.tsx`; the renderers don't change.
 */
import type { CoachResponse } from "../coach-contract";

// Illustrative sample content. Real titles/SOC codes exist in O*NET, but the prose here is mock.
const SAMPLE_OCCUPATIONS: CoachResponse = {
  branch: "answer",
  text: "Based on *organising people and writing*, here are a few O\\*NET occupations that lean on those strengths. Each one below says why it fits and what it involves.",
  citations: [
    { title: "Training and Development Specialists", socCode: "13-1151.00" },
    { title: "Public Relations Specialists", socCode: "27-3031.00" },
    { title: "Human Resources Specialists", socCode: "13-1071.00" },
  ],
  roles: [
    "Training and Development Specialists",
    "Public Relations Specialists",
    "Human Resources Specialists",
  ],
  occupations: [
    {
      title: "Training and Development Specialists",
      socCode: "13-1151.00",
      dayToDay: "Design and run programs that teach staff new skills.",
      whyItFits: "Combines organising people with writing clear learning material.",
      detail: {
        skills: ["Instructing", "Speaking", "Writing", "Learning Strategies"],
        knowledge: ["Education and Training", "Communications and Media"],
        tasks: [
          "Assess training needs across teams.",
          "Write and update course materials.",
        ],
        technologySkills: [
          { tool: "Learning management system software", hot: true, inDemand: true },
          { tool: "Microsoft PowerPoint", hot: false, inDemand: true },
          { tool: "Articulate software", hot: false, inDemand: false },
        ],
        preparation: "Usually a bachelor's degree plus some related work experience.",
      },
      nextSteps: [
        {
          label: "What transfers from my experience?",
          prefill: "What transfers from my experience to Training and Development Specialists?",
        },
        { label: "What's near this role?", prefill: "What careers are related to Training and Development Specialists?" },
      ],
    },
    {
      title: "Public Relations Specialists",
      socCode: "27-3031.00",
      dayToDay: "Shape how an organisation communicates with the public.",
      whyItFits: "Heavy on writing and coordinating people and messages.",
      detail: {
        skills: ["Writing", "Speaking", "Active Listening", "Coordination"],
        knowledge: ["Communications and Media", "English Language"],
        tasks: ["Draft press releases.", "Coordinate public-facing events."],
        technologySkills: [
          { tool: "Google Analytics", hot: true, inDemand: true },
          { tool: "Hootsuite", hot: true, inDemand: false },
          { tool: "Adobe Photoshop", hot: false, inDemand: true },
          { tool: "Cision", hot: false, inDemand: false },
        ],
        preparation: "Typically a bachelor's degree; a portfolio of writing helps.",
      },
      nextSteps: [
        { label: "What transfers from my experience?", prefill: "What transfers from my experience to Public Relations Specialists?" },
      ],
    },
    {
      title: "Human Resources Specialists",
      socCode: "13-1071.00",
      dayToDay: "Recruit, support, and develop an organisation's people.",
      whyItFits: "Organising people is the core of the work.",
      detail: {
        skills: ["Active Listening", "Speaking", "Social Perceptiveness"],
        knowledge: ["Personnel and Human Resources", "Administration and Management"],
        preparation: "Usually a bachelor's degree.",
      },
    },
  ],
};

// ---- Branch samples for the states whose renderers come in later steps ------
// These render via the dispatcher's graceful fallback (text + citation chips) until their
// dedicated renderer lands — which is exactly the degradation rule the contract promises.

const SAMPLE_DISAMBIGUATE: CoachResponse = {
  branch: "disambiguate",
  text: "“Design” could mean a few different O\\*NET occupations — which is closest to what you mean?",
  citations: [],
  roles: [],
  options: [
    { label: "Graphic design", prefill: "graphic design" },
    { label: "UX / interaction design", prefill: "ux design" },
    { label: "Industrial / product design", prefill: "industrial design" },
  ],
};

const SAMPLE_CLARIFY: CoachResponse = {
  branch: "clarify",
  text: "I'd love to help — tell me a bit more. What kind of work pulls at you, or what are you good at? You can also pick an area below.",
  citations: [],
  roles: [],
  interestOptions: [
    { id: "Realistic", label: "Hands-on / building things" },
    { id: "Investigative", label: "Research / analysis" },
    { id: "Artistic", label: "Creative / artistic" },
    { id: "Social", label: "Helping / teaching people" },
    { id: "Enterprising", label: "Leading / persuading" },
    { id: "Conventional", label: "Organising / structured work" },
  ],
};

const SAMPLE_NO_MATCH: CoachResponse = {
  branch: "no_match",
  text: "I don't have an exact match for “baker”, but these real O\\*NET occupations are close:",
  citations: [
    { title: "Bakers", socCode: "51-3011.00" },
    { title: "Chefs and Head Cooks", socCode: "35-1011.00" },
  ],
  roles: ["Bakers", "Chefs and Head Cooks"],
  closestRoles: [
    { title: "Bakers", socCode: "51-3011.00", why: "Closest direct match to what you typed." },
    { title: "Chefs and Head Cooks", socCode: "35-1011.00", why: "A culinary neighbour that shares baking skills." },
  ],
};

const SAMPLE_OUT_OF_SCOPE: CoachResponse = {
  branch: "out_of_scope",
  text: "I can't help with the weather — I'm a career coach grounded in U.S. DOL O\\*NET data. I can tell you what a job involves, the skills and knowledge it takes, and the education it usually needs.",
  citations: [],
  roles: [],
  suggestions: [
    { label: "I'm good at organising people", prefill: "I'm good at organising people and writing" },
    { label: "Something creative", prefill: "I want a career that's creative" },
  ],
};

const SAMPLE_HONEST_LIMITATION: CoachResponse = {
  branch: "honest_limitation",
  text: "O\\*NET doesn't cover state licensing rules, so I can't tell you the exact requirements for your state. I can tell you the typical education and preparation the role needs — want that instead?",
  citations: [],
  roles: [],
  offer: [{ label: "What the role typically takes", prefill: "What education does a Registered Nurse usually need?" }],
};

const SAMPLE_TRANSITION: CoachResponse = {
  branch: "transition",
  text: "Here's how a move from teaching into UX design looks, grounded in O\\*NET. This is about fit and requirements — not a prediction about you.",
  citations: [
    { title: "Secondary School Teachers", socCode: "25-2031.00" },
    { title: "Web and Digital Interface Designers", socCode: "15-1255.01" },
  ],
  roles: ["Secondary School Teachers", "Web and Digital Interface Designers"],
  source: { title: "Secondary School Teachers", socCode: "25-2031.00" },
  target: { title: "Web and Digital Interface Designers", socCode: "15-1255.01" },
  targetTasks: [
    "Design the layout and navigation of websites and app screens",
    "Create wireframes, mockups, and interactive prototypes",
    "Run usability tests and fold the findings back into the design",
    "Build and maintain design systems and style guides",
    "Work with developers to get the designs built accurately",
  ],
  transfers: [
    { label: "Instructing", kind: "skill" },
    { label: "Active Listening", kind: "skill" },
    { label: "Oral Expression", kind: "ability" },
  ],
  gaps: [
    { label: "Interaction design", kind: "skill", note: "the target needs this at a higher level" },
    { label: "Programming basics", kind: "skill" },
  ],
  preparation: { education: "Often a bachelor's degree plus a portfolio", jobZone: 4 },
  stepFlag: "This is a Job Zone 2 → 4 step — a real jump in preparation.",
};

const SAMPLE_RELATED: CoachResponse = {
  branch: "related",
  text: "Occupations next to Registered Nurses in O\\*NET's related-occupations data:",
  citations: [
    { title: "Nurse Practitioners", socCode: "29-1171.00" },
    { title: "Registered Nurses", socCode: "29-1141.00" },
  ],
  roles: ["Nurse Practitioners", "Licensed Practical and Licensed Vocational Nurses"],
  anchor: { title: "Registered Nurses", socCode: "29-1141.00" },
  relatedRoles: [
    { title: "Nurse Practitioners", socCode: "29-1171.00", why: "Shares clinical skills; a step up in scope." },
    { title: "Licensed Practical and Licensed Vocational Nurses", socCode: "29-2061.00", why: "Closely related nursing role." },
  ],
};

const SAMPLE_GUARDRAIL: CoachResponse = {
  branch: "guardrail",
  text: "I can't predict whether you'll get a job or be good at it — that's not something I can ground in O\\*NET. What I *can* do is show what a role requires and what of your experience transfers.",
  citations: [],
  roles: [],
  offer: [{ label: "What does this role require?", prefill: "What does a UX designer role require?" }],
};

// Empathy modifier (State 11): distress rides on top of a normal branch (here, clarify).
const SAMPLE_SENSITIVE: CoachResponse = {
  ...SAMPLE_CLARIFY,
  tone: "sensitive",
  text: "Losing a job is a lot to sit with. When you're ready, tell me what you're good at or drawn to and I'll find real options — or pick an area below.",
};

/**
 * Pick a mock response by crude keyword match on the message — enough to demo routing and walk
 * the states. The real routing is Lane B's intent extraction; this only stands in for the demo.
 */
export function mockCoach(message: string): CoachResponse {
  const m = message.toLowerCase();
  if (/(got fired|laid off|lost my job|desperate|i'm stuck)/.test(m)) return SAMPLE_SENSITIVE;
  if (/(weather|football|pizza|stock market)/.test(m)) return SAMPLE_OUT_OF_SCOPE;
  if (/(salary|pay|earn|wage|will i get|be good at|better for me)/.test(m)) return SAMPLE_GUARDRAIL;
  if (/(licen|certif|which state)/.test(m)) return SAMPLE_HONEST_LIMITATION;
  if (/(transfer|transition|teacher to ux|move into|switch to)/.test(m)) return SAMPLE_TRANSITION;
  if (/(related|like this|near this|what else|where could this lead)/.test(m)) return SAMPLE_RELATED;
  if (/\bdesign\b/.test(m)) return SAMPLE_DISAMBIGUATE;
  if (/(baker|something that doesn)/.test(m)) return SAMPLE_NO_MATCH;
  if (/(something different|not sure|don't know|anything|dunno)/.test(m)) return SAMPLE_CLARIFY;
  return SAMPLE_OCCUPATIONS;
}
