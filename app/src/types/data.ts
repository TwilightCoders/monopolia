/** Top-level registry of all available industries */
export interface IndustryIndex {
  industries: IndustrySummary[];
}

export interface IndustrySummary {
  id: string;
  name: string;
  description: string;
  time_range: [number, number];
  entity_count: number;
}

/** A company or organization tracked over time */
export interface Entity {
  id: string;
  name: string;
  aliases: string[];
  active_range: [number, number];
  color?: string;
}

/** A single data point: entity's share in a given year */
export interface Observation {
  entity_id: string;
  year: number;
  value: number;
  metric: string;
}

/** A noteworthy event (regulation, shock, etc.) */
export interface Event {
  id: string;
  year: number;
  type: "merger" | "regulation" | "shock" | "other";
  title: string;
  description: string;
}

/** An acquisition/merger linking two entities */
export interface Merger {
  event_id: string;
  year: number;
  acquirer_id: string;
  target_id: string;
  acquirer_name: string;
  target_name: string;
  price?: string;
  notes?: string;
}

/** Full dataset for a single industry */
export interface IndustryData {
  entities: Entity[];
  observations: Observation[];
  events: Event[];
  mergers: Merger[];
}
