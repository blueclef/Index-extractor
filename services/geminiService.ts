
import { GoogleGenAI, Type } from "@google/genai";
import type { IndexData, DocumentChunk } from '../types';

const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });

const crossReferenceSchema = {
  type: Type.OBJECT,
  properties: {
    type: {
      type: Type.STRING,
      description: 'The type of cross-reference, either "See" or "See also".'
    },
    target: {
      type: Type.STRING,
      description: 'The other term to which this entry refers.'
    }
  },
  required: ['type', 'target']
};

const indexEntryProperties = {
  term: {
    type: Type.STRING,
    description: 'The main index term. This should be a significant noun, concept, or name from the text.'
  },
  locators: {
    type: Type.ARRAY,
    items: { type: Type.STRING },
    description: 'An array of page numbers or section locators where the term appears. For example: ["24", "105-107"].'
  },
  significance: {
    type: Type.BOOLEAN,
    description: 'Set to true if this term\'s primary mention is of major significance. Defaults to false.'
  },
  crossReferences: {
    type: Type.ARRAY,
    items: crossReferenceSchema,
    description: 'A list of cross-references to other index terms.'
  },
};

const indexEntrySchema = {
  type: Type.OBJECT,
  properties: {
    ...indexEntryProperties,
    subEntries: {
      type: Type.ARRAY,
      description: 'A list of nested sub-entries. Each sub-entry must follow the same structure.',
      items: {
        type: Type.OBJECT,
        properties: {
          ...indexEntryProperties,
          subEntries: {
            type: Type.ARRAY,
            description: 'A list of second-level sub-entries.',
            items: {
              type: Type.OBJECT,
              properties: {
                ...indexEntryProperties,
                 subEntries: { type: Type.ARRAY, items: { type: Type.STRING }, maxItems: 0 }
              },
              required: ['term', 'locators', 'significance', 'crossReferences', 'subEntries']
            }
          }
        },
        required: ['term', 'locators', 'significance', 'crossReferences', 'subEntries']
      }
    }
  },
  required: ['term', 'locators', 'significance', 'crossReferences', 'subEntries']
};


const responseSchema = {
  type: Type.OBJECT,
  properties: {
    index: {
      type: Type.ARRAY,
      description: 'The root level of the generated index.',
      items: indexEntrySchema
    },
    generationNotes: {
        type: Type.ARRAY,
        items: { type: Type.STRING },
        description: 'An array of notes for the human editor about any uncertainties or difficulties encountered during index generation.'
    }
  },
  required: ['index', 'generationNotes']
};

/**
 * Generates a back-of-the-book index using the Gemini API.
 * @param documentChunks The text content of the document, chunked by page or section.
 * @returns A promise that resolves with the structured index data.
 */
export const generateIndex = async (documentChunks: DocumentChunk[]): Promise<IndexData> => {
    // Convert chunks to a string format that's easy for the model to parse.
    const documentText = documentChunks.map(chunk => `[Location: ${chunk.location}]\n${chunk.text}`).join('\n\n---\n\n');

  const prompt = `
    You are an expert indexer for academic and technical books.
    Analyze the following document text, which has been chunked by location (page number or section), and generate a comprehensive, hierarchical, back-of-the-book index.

    Follow these rules strictly:
    1.  **Identify Core Concepts:** Identify all significant terms, concepts, names of people, places, and organizations.
    2.  **Generate Locators:** For each term, you MUST identify the 'Location' (e.g., page number) where it appears and add it to the 'locators' array. This is the most important task. If a term appears on multiple pages, list all of them. You can create ranges like "105-107".
    3.  **Create Hierarchy:** Create nested sub-entries to show relationships. For example, "Gemini API" could have sub-entries for "Function Calling" and "JSON Mode". Use up to 3 levels of nesting.
    4.  **Mark Significance:** Identify a few (5-10) of the most central concepts and mark their 'significance' as true.
    5.  **Add Cross-References:**
        - Use 'See' for synonyms or to direct from a non-preferred term to the official one (e.g., "Generative AI. *See* Artificial Intelligence").
        - Use 'See also' to link to related but distinct concepts (e.g., "React. *See also* JavaScript").
    6.  **Editor Notes:** If you are uncertain about a term, cannot find a clear locator for a concept you think is important, or have other notes for the human editor, add them to the 'generationNotes' array. For example: "Could not determine a specific page for the concept 'future trends'; it was discussed generally across pages 200-250."
    7.  **Output Format:** The final output must be a single JSON object that strictly adheres to the provided schema. Do not include any text, markdown formatting, or explanations before or after the JSON object.

    Document Text to Index:
    ---
    ${documentText.substring(0, 300000)}
    ---
  `;

  try {
    const response = await ai.models.generateContent({
      model: 'gemini-2.5-pro',
      contents: prompt,
      config: {
        responseMimeType: 'application/json',
        responseSchema: responseSchema,
        temperature: 0.1,
      },
    });

    const jsonText = response.text.trim();
    if (!jsonText) {
        throw new Error("The AI returned an empty response. This may be due to a content safety filter or an internal error.");
    }

    try {
        const data = JSON.parse(jsonText);
        return data as IndexData;
    } catch (e) {
        // Attempt to fix malformed JSON
        const fixResponse = await ai.models.generateContent({
            model: 'gemini-2.5-flash',
            contents: `The following text is supposed to be a single, valid JSON object, but it has syntax errors. Please fix it and return only the corrected JSON object.\n\n${jsonText}`,
        });
        const fixedJsonText = fixResponse.text.trim();
        const jsonMatch = fixedJsonText.match(/```json\n([\s\S]*?)\n```/);
        const parsableText = jsonMatch ? jsonMatch[1] : fixedJsonText;
        return JSON.parse(parsableText) as IndexData;
    }

  } catch (error) {
    console.error('Error generating index with Gemini:', error);
    if (error instanceof SyntaxError) {
      throw new Error('Failed to parse the index data from the AI, even after attempting a fix. The response was not valid JSON.');
    }
    const errorMessage = error instanceof Error ? error.message : String(error);
    throw new Error(`An error occurred while communicating with the Gemini API: ${errorMessage}`);
  }
};
