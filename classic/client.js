export async function request(endpoint, body, signal) {
  const response = await fetch("/api/" + endpoint, {
    method: body ? "POST" : "GET",
    headers: { "Content-Type": "application/json", "X-CityMind": "1" },
    body: JSON.stringify(body),
    signal,
  });
  const result = await response.json();
  if (!response.ok) throw new Error(result.error || "Ошибка сервера");
  return result;
}
export function legacy() {
  try {
    if (localStorage.getItem("cm:migrated")) return [];
    const ids = JSON.parse(localStorage.getItem("cm:v1"));
    return Array.isArray(ids)
      ? [0, 1, 2, 3, 4].filter((i) => ids.includes(i))
      : [];
  } catch {
    return [];
  }
}
