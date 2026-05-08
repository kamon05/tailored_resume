/**
 * OpenAI API helpers — resume tailoring, cover letter, and form field answering.
 */

const OPENAI_API = 'https://api.openai.com/v1/chat/completions';
const MODEL = 'gpt-4o';

async function callOpenAI(apiKey, system, userMsg, maxTokens) {
  const res = await fetch(OPENAI_API, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model: MODEL,
      max_tokens: maxTokens || 4096,
      messages: [
        { role: 'system', content: system },
        { role: 'user', content: userMsg },
      ],
    }),
  });

  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err?.error?.message || `OpenAI API error ${res.status}`);
  }

  const data = await res.json();
  return data.choices[0].message.content;
}

// ── Tailored Resume ───────────────────────────────────────────────────────────

export async function generateTailoredResume(apiKey, baseResumeText, jobDescription) {
  const system = `You are a senior resume writer and ATS optimisation expert. You produce comprehensive, multi-page resumes that score 90%+ on ATS checkers (Toptal, Jobscan, Resume Worded). Length is never a constraint — be thorough. Return ONLY valid JSON with no markdown fences.`;

  const userMsg = `## Candidate Base Resume
${baseResumeText}

## Target Job Description
${jobDescription}

## Instructions

### Volume & depth
- Target content that fills 2+ full pages.
- Every experience entry: minimum 6 strong bullet points; senior/long-tenure roles should have 8–10.
- Bullets follow the pattern: strong action verb → specific method/technology → quantified outcome with benchmark or comparison (e.g. "reduced deployment time by 35%, cutting release cycles from 4 h to 2.6 h").

### JD-skill injection into work experience
- Extract EVERY explicitly required and preferred skill, technology, and methodology from the job description.
- For each JD skill, scan every role in the base resume and ask: "was this technology plausibly used in that context?" If yes, include it by name in a bullet for that role — even if the base resume doesn't mention it by name. The candidate used it; make it visible.
- Example: JD requires PHP → if the candidate built web backends, add a bullet naming PHP for those web roles. Do NOT add it to a machine-learning or data-engineering role where PHP makes no sense.
- Every important JD technology must appear at least once inside the experience section, not only in the skills list.
- Apply the same logic to methodologies (Agile, TDD, microservices, CI/CD, etc.) and soft-skill keywords (cross-functional, stakeholder, Agile ceremonies, etc.).

### ATS keywords
- Also weave these high-value ATS keywords into bullets and the summary wherever genuinely applicable: algorithms, code refactoring, technical documentation, security best practices, cross-platform development, user experience design, unit testing / JUnit.
- Skills section must be comprehensive and ordered by relevance to the JD.

### Leadership & seniority signals
- For every role, include at least one bullet that explicitly states leadership scope: team size, direct reports, or cross-functional coordination (e.g. "Led 6-engineer squad reporting to VP Engineering", "Coordinated delivery across 3 cross-functional product teams").
- Where available, mention reporting structure or who reported to you.

### Technical documentation
- Include at least one bullet per relevant role that demonstrates contribution to technical documentation: API references, architecture decision records (ADRs), runbooks, onboarding guides, or internal knowledge-sharing sessions.

### Communicating to non-technical stakeholders
- For senior roles include at least one bullet showing communication of complex technical or AI concepts to business leaders, clients, or non-technical cross-functional teams (e.g. "Presented LLM architecture trade-offs to C-suite stakeholders, securing $2M infrastructure budget").

### Project descriptions
- Each project bullet must specify: your unique individual contribution, the scale (data volume, user count, system size), and a concrete technical challenge overcome.

### Contact / location format
- In the location field for experience entries use "City, State" or "City, Country" only — never spell out the full state name or append "United States" / country redundantly if it is obvious.

### Spelling & consistency
- Spell all technical terms correctly and consistently (e.g. JavaScript not Javascript, GraphQL not GraphQl, TextBlob not Textblob).
- Expand any non-standard acronyms on first use.

### Optional sections — only from the base resume
- "projects": include ONLY if the base resume lists side-projects or personal projects. If none exist, omit this key entirely.
- "certifications": include ONLY if the base resume explicitly lists certifications the candidate has earned. Extract them exactly as written. Do NOT suggest, invent, or add certifications the candidate has not earned. If none exist, omit this key.
- "publications": include ONLY if the base resume mentions publications, papers, articles, or talks. If none exist, omit this key.
- Any other section (awards, volunteer, languages, etc.) follows the same rule: only include if it exists in the base resume.

### NEVER fabricate
- Do not invent employers, projects, technologies, or outcomes. Only reframe, expand, quantify, and make visible what already exists in the base resume.
- The JD-skill injection rule (above) allows naming a technology the candidate used but didn't mention — it does NOT allow claiming the candidate used something they never used.

Return ONLY valid JSON. Include only the keys that have data. Mandatory keys: headline, summary, skills, experience, education. Optional keys (omit if empty): projects, certifications, publications.

{
  "headline": "Professional tagline matching the role (pipe-separated if multiple)",
  "summary": "3-4 sentences tailored summary packed with JD keywords and seniority signals",
  "skills": {
    "Backend": ["skill1", "skill2"],
    "Frontend": [],
    "AI & ML": [],
    "Cloud & DevOps": [],
    "Databases": [],
    "Architecture": [],
    "Testing": [],
    "Other": []
  },
  "experience": [
    {
      "company": "Company Name",
      "title": "Job Title",
      "type": "Contract or Permanent or Freelance",
      "dates": "Mon YYYY - Mon YYYY",
      "location": "City, ST or Remote",
      "description": "One sentence contextualising the company and the scope of your role.",
      "bullets": [
        "Action verb + JD-required technology + quantified outcome with benchmark",
        "Leadership scope bullet (team size, reporting line, or cross-functional coordination)",
        "Technical documentation or knowledge-sharing bullet",
        "Stakeholder communication bullet (for senior roles)",
        "...(minimum 6 total, 8-10 for long tenures)"
      ]
    }
  ],
  "education": [
    {
      "school": "Institution Name",
      "degree": "Degree Title",
      "dates": "YYYY - YYYY"
    }
  ],
  "projects": [
    {
      "name": "Project Name",
      "url": "optional url",
      "description": "Brief context: your unique role + scale of the system/data",
      "bullets": ["Specific achievement with technical challenge and measurable outcome"]
    }
  ],(optional when base resume has certifications)
  "certifications": [
    {
      "name": "Certification Name — exactly as in the base resume",
      "issuer": "Issuing Organization",
      "year": "YYYY"
    }
  ],(optional when base resume has certifications)
  "publications": ["Title — Publisher / Conference / Journal"](optional when base resume has publications)
  "awards": ["Award Name — Organization / Year"](optional when base resume has awards)	
  "volunteer": ["Organization Name — Role / Dates"](optional when base resume has volunteer experience)
  "languages": ["Language Name — Proficiency Level"](optional when base resume has languages)
  "interests": ["Interest Name"](optional when base resume has interests)
  "references": ["Reference Name — Reference Type"](optional when base resume has references)
  "skills": ["Skill Name"](optional when base resume has skills)
  "education": ["School Name — Degree / Dates"](optional when base resume has education)
  "experience": ["Company Name — Job Title / Dates"](optional when base resume has experience)
}`;

  const raw = await callOpenAI(apiKey, system, userMsg, 8192);
  const cleaned = raw.replace(/^```(?:json)?\n?/m, '').replace(/\n?```$/m, '').trim();
  return JSON.parse(cleaned);
}

// ── Cover Letter ──────────────────────────────────────────────────────────────

export async function generateCoverLetter(apiKey, baseResumeText, jobDescription, jobTitle, company, personal) {
  const system = `You are an expert cover letter writer. Write a compelling, authentic cover letter that directly connects the candidate's background to the specific role. Do NOT use generic platitudes. Be specific and direct. Return ONLY the plain cover letter text — no JSON, no markdown.`;

  const userMsg = `## Candidate Profile
Name: ${personal.firstName} ${personal.lastName}
Location: ${personal.location || ''}
LinkedIn: ${personal.linkedin || ''}

## Base Resume
${baseResumeText}

## Target Role
Job Title: ${jobTitle}
Company: ${company}

## Job Description
${jobDescription}

Write a professional cover letter with:
- Opening paragraph: why this specific role at this specific company excites you, reference something concrete from the job description.
- 2 body paragraphs: draw direct connections between your most relevant experience/achievements and the key requirements of the role. Be specific — name technologies, outcomes, numbers.
- Closing paragraph: confident call to action.
- Keep it under 400 words total.
- Use first person throughout. Do NOT start with "I am writing to...".
- Do NOT include address blocks, date, or "Dear Hiring Manager" — just the body paragraphs starting from the opening.`;

  return callOpenAI(apiKey, system, userMsg, 1024);
}

// ── Form Field Answers ────────────────────────────────────────────────────────

export async function generateFormAnswers(apiKey, unknownFields, personal, jobTitle, company, jobDescription) {
  if (!unknownFields.length) return {};

  const system = `You are helping a job applicant fill out an application form honestly and professionally. Answer each question based on the profile. Be concise. Return ONLY valid JSON.`;

  const profile = [
    personal.firstName && `Name: ${personal.firstName} ${personal.lastName}`,
    personal.location && `Location: ${personal.location}`,
    personal.linkedin && `LinkedIn: ${personal.linkedin}`,
    personal.github && `GitHub: ${personal.github}`,
    personal.baseResume && `Resume:\n${personal.baseResume.slice(0, 1200)}`,
  ].filter(Boolean).join('\n');

  const userMsg = `## Profile\n${profile}\n\n## Job\n${jobTitle} at ${company}\n${jobDescription.slice(0, 600)}\n\n## Questions\n${JSON.stringify(unknownFields)}\n\nReturn: { "question label": "answer" }`;

  const raw = await callOpenAI(apiKey, system, userMsg, 1024);
  const cleaned = raw.replace(/^```(?:json)?\n?/m, '').replace(/\n?```$/m, '').trim();
  try { return JSON.parse(cleaned); } catch { return {}; }
}
