
export interface CrossReference {
  type: 'See' | 'See also';
  target: string;
}

export interface IndexEntry {
  id: string;
  term: string;
  locators: string[];
  significance: boolean;
  crossReferences: CrossReference[];
  subEntries: IndexEntry[];
}

export interface IndexData {
  index: IndexEntry[];
  generationNotes?: string[];
}

export interface DocumentChunk {
  location: string; // e.g., "Page 5" or "Chapter 3"
  text: string;
}
