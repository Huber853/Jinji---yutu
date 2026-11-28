import battlesJson from "./catalog/battles.json";
import extrasJson from "./catalog/extras.json";
import seatsJson from "./catalog/seats.json";
import type { Battle, ExtraRegime, SeatProps } from "./types";

export const battles = battlesJson as Battle[];

export const extras = extrasJson as ExtraRegime[];

export const seats = seatsJson as unknown as {
  type: "FeatureCollection";
  features: Array<{
    type: "Feature";
    id: string;
    properties: SeatProps;
    geometry: { type: "Point"; coordinates: [number, number] };
  }>;
};
