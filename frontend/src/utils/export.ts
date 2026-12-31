import type { ResumeProfile, SkillGapResult } from "@/types";

export function downloadTextFile(filename: string, content: string, mime = "text/markdown") {
  const blob = new Blob([content], { type: `${mime};charset=utf-8` });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function exportResumeSummary(resume: ResumeProfile, userName: string) {
  const lines = [
    `# Resume Summary — ${userName}`,
    `**Source File:** ${resume.filename}`,
    `**Completeness Score:** ${resume.completeness_score}%`,
    `**Skills Detected:** ${resume.extracted_skills.length}`,
    "",
    "## Identified Skills",
    ...resume.extracted_skills.map(
      (s) => `- **${s.skill_name}** (${s.category}) — Confidence: ${Math.round(s.confidence * 100)}%`
    ),
    "",
    "## Education",
    ...(resume.education.length ? resume.education.map((e) => `- ${e}`) : ["- Not detected"]),
    "",
    "## Projects",
    ...(resume.projects.length ? resume.projects.map((p) => `- ${p}`) : ["- Not detected"]),
    "",
    "## Experience",
    ...(resume.experience.length ? resume.experience.map((e) => `- ${e}`) : ["- Not detected"]),
  ];
  downloadTextFile(`SkillBridge_Resume_Summary_${userName.replace(/\s+/g, "_")}.md`, lines.join("\n"));
}

export function exportSkillGapReport(result: SkillGapResult, userName: string) {
  const lines = [
    `# SkillBridge AI — Skill Gap Analysis Report`,
    `**Student:** ${userName}`,
    `**Target Role:** ${result.job_title}`,
    `**Engine:** ${result.engine_mode}`,
    `**Date:** ${new Date().toLocaleDateString()}`,
    "",
    "## Readiness Summary",
    `- **Job Readiness Score:** ${result.readiness_score}%`,
    `- **Skill Match Percentage:** ${result.matching_percentage}%`,
    `- **Required Skills Coverage:** ${result.required_coverage}%`,
    `- **Matched Skills:** ${result.matched_count}`,
    `- **Related Skills:** ${result.related_count}`,
    `- **Missing Skills:** ${result.missing_count}`,
    `- **Estimated Study Hours Saved:** ${result.hours_saved} hrs`,
    "",
    "## Matched Skills",
    ...result.matched_skills.map((s) => `- ${s.skill_name} (${s.category}, ${s.proficiency})`),
    "",
    "## Related Skills (Bridgeable)",
    ...result.related_skills.map(
      (s) => `- ${s.skill_name} ← related to **${s.related_to}** (${Math.round(s.similarity * 100)}% match)`
    ),
    "",
    "## Missing Skills (Prioritized)",
    ...result.missing_skills.map(
      (s) => `- **[${s.priority}] ${s.skill_name}** (${s.category}) — ${s.explanation}`
    ),
  ];
  downloadTextFile(
    `SkillBridge_Gap_Report_${result.job_title.replace(/\s+/g, "_")}.md`,
    lines.join("\n")
  );
}
