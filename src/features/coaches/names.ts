// A session stores its coaches as one text value, "Name, Name".

export function splitCoachNames(value: string): string[] {
  return value
    .split(',')
    .map((n) => n.trim())
    .filter((n) => n !== '');
}

const same = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();

export function hasCoach(value: string, name: string): boolean {
  return splitCoachNames(value).some((n) => same(n, name));
}

export function toggleCoach(value: string, name: string): string {
  const names = splitCoachNames(value);
  const next = hasCoach(value, name) ? names.filter((n) => !same(n, name)) : [...names, name];
  return next.join(', ');
}

// A single coach's name can't contain the separator.
export function cleanCoachName(name: string): string {
  return name.replace(/,/g, ' ').replace(/\s+/g, ' ').trim();
}
