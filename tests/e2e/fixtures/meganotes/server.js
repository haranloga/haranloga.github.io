// Test copy of the parts of meganotes' server.js that scripts/speaking-lab.cjs reads (tests/e2e/fixtures/meganotes)
/* Language journeys (test) */
/* Natural voice (test) */
/* Speaking Lab (Interview Prep → test) */
const SPEAK_COACH_SYSTEM = `You coach spoken English (test). Answer with ONE JSON object: {"summary": "", "fixes": [], "structure": "", "clearer": "", "next": "", "scores": {}, "level": {}}`;
const SPEAK_RP_SYSTEM = `You play the interviewer (test). Answer with ONE JSON object: {"react": "", "question": ""}`;
const SPEAK_RP_FEEDBACK = `You coach interviews (test). Answer with ONE JSON object: {"summary": "", "strengths": [], "improve": [], "best": "", "weakest": "", "scores": {}, "level": {}}`;
/* Files section (test) */
