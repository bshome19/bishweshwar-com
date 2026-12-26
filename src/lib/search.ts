export interface SearchItem {
  title: string;
  href: string;
  where: string;
  words: string;
}

/** Items containing every word of the query. Matches in the title come first. */
export function searchItems(items: SearchItem[], query: string): SearchItem[] {
  const terms = query.toLowerCase().split(/\s+/).filter(Boolean);
  return items
    .map((item) => {
      const title = item.title.toLowerCase();
      const all = `${title} ${item.where} ${item.words}`.toLowerCase();
      if (!terms.every((term) => all.includes(term))) return { item, score: 0 };
      return { item, score: 1 + terms.filter((term) => title.includes(term)).length };
    })
    .filter(({ score }) => score > 0)
    .sort((a, b) => b.score - a.score)
    .map(({ item }) => item);
}
