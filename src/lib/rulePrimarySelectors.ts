export function rulePrimarySelectorsForCheck(rule: {
  matches?: string[];
  anyMatches?: string[];
}): string[] {
  if (Array.isArray(rule.matches) && rule.matches.length > 0) return rule.matches;
  if (Array.isArray(rule.anyMatches) && rule.anyMatches.length > 0) return rule.anyMatches;
  return [];
}
