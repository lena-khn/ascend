// Curated, credible books mapped to goals. "start" gives a general way in, not exact chapter
// numbers, so it stays accurate across editions.

export type Book = { id: string; title: string; author: string; goals: string[]; why: string; learn: string; start: string; minAge?: number; pages: number };

export const BOOKS: Book[] = [
  { id: 'atomic', title: 'Atomic Habits', author: 'James Clear', goals: ['discipline', 'routines', 'consistency', 'procrastination', 'productivity'], why: 'The clearest practical guide to building habits that stick.', learn: 'Make habits obvious, attractive, easy and satisfying; identity-based habits.', start: 'Read the opening chapters on systems and identity, then the first “law” before changing anything.', pages: 320 },
  { id: '7habits', title: 'The 7 Habits of Highly Effective People', author: 'Stephen R. Covey', goals: ['discipline', 'career', 'confidence', 'productivity'], why: 'A long-term framework for character and priorities.', learn: 'Being proactive, beginning with the end in mind, putting first things first.', start: 'Start with the first three habits; they cover self-leadership.', pages: 380 },
  { id: 'deepwork', title: 'Deep Work', author: 'Cal Newport', goals: ['productivity', 'procrastination', 'academics', 'skills'], why: 'Teaches how to focus without distraction on hard work.', learn: 'Scheduling focus blocks, embracing boredom, cutting shallow work.', start: 'Read the rules section and try one 60-minute focus block the same day.', pages: 300 },
  { id: 'fastslow', title: 'Thinking, Fast and Slow', author: 'Daniel Kahneman', goals: ['thinking'], why: 'A foundational look at how judgement and bias work.', learn: 'System 1 and 2, common biases, better decisions.', start: 'Read Part I slowly; it sets up everything else. It’s dense, so 10 pages a day is fine.', pages: 500 },
  { id: 'money', title: 'The Psychology of Money', author: 'Morgan Housel', goals: ['money', 'career'], why: 'Short, readable lessons on behaviour with money.', learn: 'Why patience and saving beat cleverness; compounding; enough.', start: 'Chapters are short and independent; read one per day.', pages: 250 },
  { id: 'makeitstick', title: 'Make It Stick', author: 'Brown, Roediger & McDaniel', goals: ['academics', 'skills', 'thinking', 'reading'], why: 'Research-based study techniques that actually work.', learn: 'Retrieval practice, spacing, interleaving — and why rereading fails.', start: 'Read the first chapter and switch your next study session to self-testing.', pages: 330 },
  { id: 'peak', title: 'Peak', author: 'Anders Ericsson & Robert Pool', goals: ['skills', 'athletic', 'academics'], why: 'How deliberate practice builds expert skill.', learn: 'Focused practice on weaknesses with fast feedback.', start: 'Read the early chapters on purposeful practice, then design one practice session.', pages: 300 },
  { id: 'ultralearning', title: 'Ultralearning', author: 'Scott H. Young', goals: ['skills', 'academics'], why: 'A practical playbook for learning hard skills fast.', learn: 'Metalearning, drilling, directness, feedback.', start: 'Skim the principles, then plan one small learning project.', pages: 300 },
  { id: 'mindset', title: 'Mindset', author: 'Carol S. Dweck', goals: ['confidence', 'wellbeing', 'academics'], why: 'How beliefs about ability shape effort and resilience.', learn: 'Fixed vs growth mindset in school, sport and relationships.', start: 'Read the first two chapters and notice your own fixed-mindset thoughts.', pages: 280 },
  { id: 'carnegie', title: 'How to Win Friends and Influence People', author: 'Dale Carnegie', goals: ['confidence', 'career'], why: 'Timeless, practical social skills.', learn: 'Genuine interest in others, remembering names, avoiding arguments.', start: 'Practise one principle per week instead of reading it all at once.', pages: 290 },
  { id: 'frankl', title: 'Man’s Search for Meaning', author: 'Viktor E. Frankl', goals: ['wellbeing', 'spiritual'], why: 'A profound book on purpose and resilience.', learn: 'Finding meaning in difficulty; the freedom to choose your response.', start: 'Read the first part (his experience) before the theory.', pages: 180, minAge: 15 },
  { id: 'meditations', title: 'Meditations', author: 'Marcus Aurelius', goals: ['discipline', 'wellbeing', 'spiritual'], why: 'Short reflections on self-control and character.', learn: 'Stoic ideas: focus on what you control; act with virtue.', start: 'Read a few passages a day and journal one line about them.', pages: 250 },
  { id: 'obstacle', title: 'The Obstacle Is the Way', author: 'Ryan Holiday', goals: ['discipline', 'consistency', 'confidence'], why: 'Turns Stoic ideas into practical resilience.', learn: 'Perception, action and will when things go wrong.', start: 'Short chapters; read one each morning.', pages: 200 },
  { id: 'gtd', title: 'Getting Things Done', author: 'David Allen', goals: ['productivity', 'procrastination', 'routines'], why: 'A complete system for capturing and organising tasks.', learn: 'Capture, clarify, organise, review, engage.', start: 'Do the weekly review described in the book once before adopting the full system.', pages: 350 },
  { id: 'indistractable', title: 'Indistractable', author: 'Nir Eyal', goals: ['procrastination', 'productivity'], why: 'Practical tactics for handling distraction.', learn: 'Internal triggers, timeboxing, removing external triggers.', start: 'Start with the section on internal triggers.', pages: 290 },
  { id: 'sogood', title: 'So Good They Can’t Ignore You', author: 'Cal Newport', goals: ['career', 'skills'], why: 'Why skill, not passion alone, builds a great career.', learn: 'Career capital and deliberate practice at work.', start: 'Read the first rule, then list skills that would make you rare.', pages: 290 },
  { id: 'leanstartup', title: 'The Lean Startup', author: 'Eric Ries', goals: ['career'], why: 'The standard guide to testing business ideas cheaply.', learn: 'Minimum viable products, build-measure-learn, pivots.', start: 'Read the “Vision” section, then write down your riskiest assumption.', pages: 330 },
  { id: 'sethi', title: 'I Will Teach You to Be Rich', author: 'Ramit Sethi', goals: ['money'], why: 'A step-by-step personal finance setup.', learn: 'Automating savings, conscious spending, investing basics.', start: 'Follow the first week’s setup steps before reading ahead.', pages: 350, minAge: 16 },
];

/** Up to `n` books for the chosen goals, age-appropriate, most-matching first. */
export function recommendBooks(goals: string[], minor: boolean, n = 4): Book[] {
  return BOOKS.filter((b) => !minor || !b.minAge || b.minAge <= 15)
    .map((b) => ({ b, score: b.goals.filter((g) => goals.includes(g)).length }))
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, n)
    .map((x) => x.b);
}

export const bookById = (id: string) => BOOKS.find((b) => b.id === id);
