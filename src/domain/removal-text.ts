// What the questions before deleting say (AGENTS.md, section 8): what goes
// away, what stays, in the right number. Pure.

export function fileRemovalLines(use: { assessments: number; planRule: boolean }): string[] {
  const lines = ["O arquivo sai do app e não dá para desfazer."];
  if (use.assessments === 1) lines.push("A avaliação lida dele continua, mas sem o link para o arquivo.");
  if (use.assessments > 1) lines.push(`As ${use.assessments} avaliações lidas dele continuam, mas sem o link para o arquivo.`);
  if (use.planRule) lines.push("A regra copiada do plano deixa de aparecer.");
  return lines;
}
