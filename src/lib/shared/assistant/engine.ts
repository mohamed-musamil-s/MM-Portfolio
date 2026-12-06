import { ASSISTANT_INTENTS, type AssistantContent, type AssistantIntent } from "../content/assistant-schema";
import type { HomeContent } from "../content/home-schema";
import type { HomeSection, SectionVisibility } from "../content/home-sections";
import { isDownloadHref } from "../downloads";

/*
 * The portfolio chat bot's answers (docs/components/ASSISTANT_BUSINESS.md §4):
 * rule-based, built only from the home content. Order: a named project, a
 * named company, a named skill, then a topic by keywords, else the fallback.
 * Hidden sections never answer.
 */

/** A card under an answer: the resume file, a profile link or the email address. */
export type AssistantLink = { kind: "file" | "link" | "email"; label: string; value: string; href: string };

export type AssistantAnswer = {
  body: string;
  /** The home section the answer is about (for the "show on the page" link); null for none. */
  section: HomeSection | null;
  /** False when nothing matched and the fallback was given. */
  answered: boolean;
  /** Offer the quick replies again (after the greeting and the fallback). */
  suggestions: boolean;
  /** Share cards under the answer (resume and contact links); empty for most answers. */
  links: AssistantLink[];
};

export type AssistantSources = { home: HomeContent; visible: SectionVisibility; assistant: AssistantContent };

/** Items listed per answer before "and {n} more". */
const LIST_MAX = 6;
/** Skills named per group in the skills overview. */
const SKILLS_PER_GROUP = 6;

/** Short words that are also tech names ("Go", "C"): too common to count as a mention. */
const TOO_COMMON = new Set([
  "a",
  "c",
  "r",
  "go",
  "it",
  "is",
  "in",
  "on",
  "do",
  "make",
  "next",
  "express",
  "swift",
  "rest",
]);

const SECTION_OF: Record<AssistantIntent, HomeSection | null> = {
  about: "about",
  experience: "experience",
  skills: "skills",
  work: "work",
  education: "education",
  recognition: "recognition",
  resume: "contact",
  contact: "contact",
  thanks: null,
  greeting: null,
};

/** Lower case; letters, digits, + and # kept; everything else one space; padded so `includes(" word ")` finds whole words. */
export const normalize = (text: string): string =>
  ` ${text
    .toLowerCase()
    .replace(/[^a-z0-9+#]+/g, " ")
    .trim()} `;

const fill = (text: string, values: Record<string, string | number>) =>
  text.replace(/\{(\w+)\}/g, (match, key: string) => String(values[key] ?? match));

const plain = (text: string) => text.replace(/\*\*/g, "");

/** Ways a name can be written: "Node.js" → "node js", "nodejs", "node". */
const variantsOf = (name: string): string[] => {
  const spaced = normalize(name).trim();
  const joined = spaced.replace(/ /g, "");
  const base = spaced.endsWith(" js") ? spaced.slice(0, -3) : "";
  return [...new Set([spaced, joined, base])].filter((variant) => variant.length > 0 && !TOO_COMMON.has(variant));
};

const mentions = (question: string, name: string) =>
  variantsOf(name).some((variant) => question.includes(` ${variant} `));

const bulleted = (items: string[], more: string) => {
  const lines = items.slice(0, LIST_MAX).map((item) => `• ${item}`);
  if (items.length > LIST_MAX) {
    lines.push(fill(more, { n: items.length - LIST_MAX }));
  }
  return lines.join("\n");
};

const answer = (
  body: string,
  section: HomeSection | null,
  suggestions = false,
  links: AssistantLink[] = [],
): AssistantAnswer => ({ body, section, answered: true, suggestions, links });

const isPdf = (href: string) => /\.pdf$/i.test(href.split(/[?#]/)[0] ?? "");

/** Contact details with a link; a file is a site download, a PDF, or one labelled like a resume keyword. */
const contactLinks = ({ home, assistant }: AssistantSources): AssistantLink[] =>
  home.contact.details
    .filter((detail) => detail.href)
    .map((detail) => {
      const label = normalize(detail.label);
      const resume =
        isDownloadHref(detail.href) ||
        isPdf(detail.href) ||
        assistant.intents.resume.keywords.some((keyword) => mentions(label, keyword));
      return { kind: resume ? "file" : "link", label: detail.label, value: detail.value, href: detail.href };
    });

/** The cards a topic hands over: the resume for `resume`, the address and every link for `contact`. */
const topicLinks = (intent: AssistantIntent, sources: AssistantSources): AssistantLink[] => {
  const { home, assistant } = sources;
  switch (intent) {
    case "resume":
      return contactLinks(sources).filter((link) => link.kind === "file");
    case "contact": {
      const email: AssistantLink[] = home.contact.email
        ? [
            {
              kind: "email",
              label: assistant.share.email,
              value: home.contact.email,
              href: `mailto:${home.contact.email}`,
            },
          ]
        : [];
      return [...email, ...contactLinks(sources)];
    }
    default:
      return [];
  }
};

const findProject = (question: string, { home, visible, assistant }: AssistantSources) => {
  if (!visible.work) return null;
  const project = home.work.projects.find((item) => mentions(question, item.title));
  if (!project) return null;
  const { title, category, period } = project;
  const head = fill(assistant.templates.project, { title, category, period, owner: home.nav.name });
  return answer(`${head}\n\n${project.summary}`, "work");
};

const findCompany = (question: string, { home, visible, assistant }: AssistantSources) => {
  if (!visible.experience) return null;
  const role = home.experience.roles.find((item) => mentions(question, item.company));
  if (!role) return null;
  const { company, title, period, location } = role;
  const head = fill(assistant.templates.company, { company, title, period, location, owner: home.nav.name });
  return answer(`${head}\n\n${bulleted(role.highlights.map(plain), assistant.templates.more)}`, "experience");
};

const findSkill = (question: string, { home, visible, assistant }: AssistantSources) => {
  const grouped = visible.skills
    ? home.skills.groups.flatMap((group) => group.skills.map((skill) => ({ name: skill.name, group: group.title })))
    : [];
  const stacked = visible.experience
    ? home.experience.roles.flatMap((role) => role.stack.map((skill) => ({ name: skill.name, group: "" })))
    : [];
  // Longest names first, so "React Native" wins over "React".
  const known = [...grouped, ...stacked].sort((a, b) => b.name.length - a.name.length);
  const hit = known.find((skill) => mentions(question, skill.name));
  if (!hit) return null;
  const same = normalize(hit.name);
  const group = grouped.find((skill) => normalize(skill.name) === same)?.group ?? "";
  const roles = visible.experience
    ? home.experience.roles
        .filter((role) => role.stack.some((skill) => normalize(skill.name) === same))
        .map((role) => role.company)
    : [];
  const values = { skill: hit.name, group, roles: [...new Set(roles)].join(", "), owner: home.nav.name };
  const lines = [
    group ? fill(assistant.templates.skill, values) : "",
    roles.length > 0 ? fill(assistant.templates.skillUsed, values) : "",
  ].filter(Boolean);
  return answer(lines.join(" "), group ? "skills" : "experience");
};

/** The list that follows a topic's first line; null when the topic has nothing to say. */
const topicList = (intent: AssistantIntent, { home, assistant }: AssistantSources): string | null => {
  const { more } = assistant.templates;
  switch (intent) {
    case "about":
      return home.about.paragraphs[0] ? plain(home.about.paragraphs[0]) : null;
    case "experience":
      return bulleted(
        home.experience.roles.map((role) => `${role.title} · ${role.company} · ${role.period}`),
        more,
      );
    case "skills":
      return bulleted(
        home.skills.groups.map((group) => {
          const names = group.skills.map((skill) => skill.name);
          const rest = names.length > SKILLS_PER_GROUP ? "…" : "";
          return `${group.title}: ${names.slice(0, SKILLS_PER_GROUP).join(", ")}${rest}`;
        }),
        more,
      );
    case "work":
      return bulleted(
        home.work.projects.map((project) => `${project.title} (${project.category}, ${project.period})`),
        more,
      );
    case "education":
      return bulleted(
        home.education.items.map((item) => `${item.title}, ${item.org} (${item.year})`),
        more,
      );
    case "recognition":
      return home.recognition.awards.length > 0
        ? bulleted(
            home.recognition.awards.map(
              (award) => `${award.title}, ${award.org}${award.year ? ` (${award.year})` : ""}`,
            ),
            more,
          )
        : null;
    case "resume":
      // Only a reply line: the file itself comes as a card, and without one there's nothing to hand over.
      return "";
    case "contact": {
      // Details with a link come as cards; the rest (location, availability) are listed.
      const lines = home.contact.details
        .filter((detail) => !detail.href)
        .map((detail) => `${detail.label}: ${detail.value}`);
      return lines.length > 0 ? bulleted(lines, more) : "";
    }
    case "thanks":
    case "greeting":
      return "";
  }
};

const findTopic = (question: string, sources: AssistantSources) => {
  const { assistant, visible, home } = sources;
  const scored = ASSISTANT_INTENTS.map((intent) => ({
    intent,
    score: assistant.intents[intent].keywords.filter((keyword) => {
      const phrase = normalize(keyword).trim();
      return phrase.length > 0 && question.includes(` ${phrase} `);
    }).length,
  }))
    .filter(({ intent, score }) => {
      const section = SECTION_OF[intent];
      return score > 0 && (!section || visible[section]);
    })
    // Stable sort: ties keep ASSISTANT_INTENTS order.
    .sort((a, b) => b.score - a.score);

  for (const { intent } of scored) {
    const list = topicList(intent, sources);
    const links = topicLinks(intent, sources);
    if (list === null || (intent === "resume" && links.length === 0)) continue;
    const reply = fill(assistant.intents[intent].reply, { owner: home.nav.name });
    return answer(list ? `${reply}\n\n${list}` : reply, SECTION_OF[intent], intent === "greeting", links);
  }
  return null;
};

export const answerQuestion = (raw: string, sources: AssistantSources): AssistantAnswer => {
  const question = normalize(raw);
  return (
    findProject(question, sources) ??
    findCompany(question, sources) ??
    findSkill(question, sources) ??
    findTopic(question, sources) ?? {
      body: fill(sources.assistant.fallback, { owner: sources.home.nav.name }),
      section: null,
      answered: false,
      suggestions: true,
      links: [],
    }
  );
};

/**
 * The quick questions the bot can answer right now. A suggestion about a hidden
 * section (Selected work while it's off in Launchpad) is left out, and comes
 * back by itself when the section is shown again.
 */
export const answerableSuggestions = (sources: AssistantSources) =>
  sources.assistant.suggestions.filter((suggestion) => answerQuestion(suggestion.question, sources).answered);
