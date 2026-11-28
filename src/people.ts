import raw from "./catalog/people.json";

export type Office = { when: string; post: string };
export type StoryBit = { title: string; quote: string; gloss: string; path: string };
export type MapLink = { year: number; label: string; lon: number; lat: number };

export type Person = {
  id: string;
  name: string;
  courtesy?: string;
  childhood?: string;
  origin: string;
  dates: string;
  birth: number;
  death: number;
  regime: string;
  role: string;
  year: number;
  place: string;
  lon: number;
  lat: number;
  portrait?: string;
  credit?: string;
  life: string;
  offices: Office[];
  stories: StoryBit[];
  links: MapLink[];
  sources: string;
};

export const PEOPLE = raw as Person[];

export function personActive(person: Person, year: number): boolean {
  if (year >= person.birth && year <= person.death) return true;
  if (person.death < 265 && year <= 266) return true;
  return false;
}
