import { FactItem } from '../types/app';
import factsData from './facts_index.json';

export const ALL_FACTS: FactItem[] = factsData as FactItem[];

export const FACT_MAP: Map<string, FactItem> = new Map(
  ALL_FACTS.map((f) => [f.id, f])
);

export const ALL_FACT_CATEGORIES: string[] = Array.from(
  new Set(ALL_FACTS.map((f) => f.category))
);
