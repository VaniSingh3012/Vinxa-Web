export interface Line {
  speaker: number;
  start: number;
  text: string;
}

export interface Highlight {
  t: number;
  label?: string;
}

export interface SourcedItem {
  text: string;
  sourceTime: number | null;
}

export interface ActionItem {
  task: string;
  owner: string | null;
  due: string | null;
  sourceTime: number | null;
}

export interface RollingDraft {
  summary: string;
  decisions: SourcedItem[];
  actionItems: ActionItem[];
}

export interface Notes {
  id: string;
  title: string;
  lines: Line[];
  highlights: Highlight[];
  summary: string;
  decisions: SourcedItem[];
  actionItems: ActionItem[];
  createdAt: number;
}
