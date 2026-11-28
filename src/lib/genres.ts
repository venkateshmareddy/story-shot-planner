export type Genre = {
  id: string;
  name: string;
  /** An editable starting direction, written so the creator can change it before asking for ideas. */
  prompt: string;
  /** CSS colours for the card's panel. No imagery: the panel is two gradient stops. */
  from: string;
  to: string;
};

export const GENRES: readonly Genre[] = [
  { id: "fantasy", name: "Fantasy", prompt: "A fantasy short film about a small, humble hero who finds a hidden magic and has to protect it.", from: "#4b2f7a", to: "#1f1442" },
  { id: "sci-fi", name: "Sci-Fi", prompt: "A science-fiction short film set in the near future, where one ordinary person faces a choice that technology made possible.", from: "#0f5d73", to: "#08242e" },
  { id: "mystery", name: "Mystery", prompt: "A mystery short film where a small, strange detail doesn’t add up, and one person decides to find out why.", from: "#5a4a22", to: "#241d0c" },
  { id: "drama", name: "Drama", prompt: "A quiet drama about two people who have never said what they mean, and one evening that changes that.", from: "#7a3b2e", to: "#2e1510" },
  { id: "comedy", name: "Comedy", prompt: "A comedy short film about a small mistake that keeps growing until everyone in town is involved.", from: "#8a6a12", to: "#33270a" },
  { id: "thriller", name: "Thriller", prompt: "A tense thriller set over one night, where someone realises they are not alone.", from: "#6b1f2a", to: "#240a0f" },
  { id: "horror", name: "Horror", prompt: "A slow-building horror short film where something familiar at home slowly becomes wrong.", from: "#2f3a2f", to: "#0d120d" },
  { id: "romance", name: "Romance", prompt: "A romance short film about two strangers whose paths keep crossing on one ordinary day.", from: "#8a3a5c", to: "#30121f" },
  { id: "adventure", name: "Adventure", prompt: "An adventure short film about a journey with a deadline, one clear goal and a companion who slows things down.", from: "#2f6b3a", to: "#0f2614" },
  { id: "fable", name: "Fable", prompt: "A short fable with a simple moral, told in a way that feels fresh, about a choice and its consequences.", from: "#6b5a2f", to: "#262010" },
];

export function genreById(id: string): Genre | undefined {
  return GENRES.find((genre) => genre.id === id);
}
