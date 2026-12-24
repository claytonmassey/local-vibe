export type GroupSearchFilters = {
  q?: string;
  city?: string;
  radius?: string;
  category?: string;
  audience?: string;
  status?: string;
  membership?: string;
  day?: string;
  chip?: string;
};

export function groupsHref(filters: GroupSearchFilters, day = filters.day): string {
  const params = new URLSearchParams();
  if (filters.q) params.set("q", filters.q);
  if (filters.city) params.set("city", filters.city);
  if (filters.radius && (filters.city || filters.radius !== "any")) params.set("radius", filters.radius);
  if (filters.category) params.set("category", filters.category);
  if (filters.audience) params.set("audience", filters.audience);
  if (filters.status) params.set("status", filters.status);
  if (filters.membership) params.set("membership", filters.membership);
  if (day) params.set("day", day);
  if (filters.chip) params.set("chip", filters.chip);
  const query = params.toString();
  return query ? `/groups?${query}` : "/groups";
}
