import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, statSync } from "node:fs";
import path from "node:path";

const RULES = [
	{ pattern: /(^|\/)tests\/.+\.(php|[jt]sx?)$/, skills: ["testing-best-practices"] },
	{ pattern: /\.php$/, skills: ["laravel-best-practices"] },
	{
		pattern: /\.[jt]sx$/,
		skills: ["tailwindcss-development", "vercel-react-best-practices", "vercel-composition-patterns"],
	},
	{ pattern: /\.css$/, skills: ["tailwindcss-development"] },
];

const skillsFor = (file) => RULES.find(({ pattern }) => pattern.test(file))?.skills ?? [];

/** A subagent has its own transcript, because skills loaded by the main session are not in its context. */
function transcriptPath({ transcript_path: main, agent_id: agentId }) {
	const own = agentId && path.join(main.replace(/\.jsonl$/, ""), "subagents", `agent-${agentId}.jsonl`);

	return own && existsSync(own) ? own : main;
}

function readTranscript(input) {
	return readFileSync(transcriptPath(input), "utf8").split("\n");
}

function parse(line) {
	try {
		return JSON.parse(line);
	} catch {
		return null;
	}
}

function loadsSkill(entry, skill) {
	const content = entry?.message?.content;

	if (entry?.type === "user") {
		const text = typeof content === "string" ? content : "";

		return text.includes(`<command-name>/${skill}</command-name>`);
	}

	return (
		entry?.type === "assistant" &&
		Array.isArray(content) &&
		content.some(
			({ type, name, input }) =>
				type === "tool_use" &&
				((name === "Skill" && input.skill === skill) ||
					(name === "Read" && input.file_path?.endsWith(`/skills/${skill}/SKILL.md`))),
		)
	);
}

function isLoaded(lines, skill) {
	return lines.some((line) => line.includes(skill) && loadsSkill(parse(line), skill));
}

function turnStart(lines, promptId) {
	const first = lines.find((line) => promptId && line.includes(promptId) && parse(line)?.timestamp);

	return first ? Date.parse(parse(first).timestamp) : null;
}

function filesChangedSince(start, cwd) {
	const git = (...args) => execFileSync("git", args, { cwd, encoding: "utf8" });
	const root = git("rev-parse", "--show-toplevel").trim();
	const list = (...args) => git("-C", root, ...args).split("\0");
	const files = new Set([
		...list("diff", "HEAD", "--name-only", "-z"),
		...list("ls-files", "--others", "--exclude-standard", "-z"),
		...list("log", `--since=${new Date(start).toISOString()}`, "--format=", "--name-only", "-z"),
	]);

	return [...files].filter((file) => {
		const stats = file && statSync(path.join(root, file), { throwIfNoEntry: false });

		return stats && stats.mtimeMs >= start;
	});
}

function checkEdit(input) {
	const file = path.resolve(input.cwd, input.tool_input.file_path);
	const relative = path.relative(process.env.CLAUDE_PROJECT_DIR ?? input.cwd, file);
	const skills = relative.startsWith("..") ? [] : skillsFor(relative);

	if (skills.length === 0) {
		return null;
	}

	const lines = readTranscript(input);
	const missing = skills.filter((skill) => !isLoaded(lines, skill));

	if (missing.length === 0) {
		return null;
	}

	return {
		hookSpecificOutput: {
			hookEventName: "PreToolUse",
			permissionDecision: "deny",
			permissionDecisionReason: `Load these skills with the Skill tool, then edit ${relative} following them: ${missing.join(", ")}.`,
		},
	};
}

function checkTurn(input) {
	if (input.stop_hook_active) {
		return null;
	}

	const lines = readTranscript(input);
	const start = turnStart(lines, input.prompt_id);

	if (start === null) {
		return null;
	}

	const changed = filesChangedSince(start, input.cwd);
	const missing = [...new Set(changed.flatMap(skillsFor))].filter((skill) => !isLoaded(lines, skill));

	if (missing.length === 0) {
		return null;
	}

	const steps = missing.map((skill) => {
		const files = changed.filter((file) => skillsFor(file).includes(skill));

		return `Load the ${skill} skill and check these files against it: ${files.join(", ")}.`;
	});

	return { decision: "block", reason: steps.join("\n") };
}

const input = JSON.parse(readFileSync(0, "utf8"));
const result = input.hook_event_name === "Stop" ? checkTurn(input) : checkEdit(input);

if (result) {
	console.log(JSON.stringify(result));
}
