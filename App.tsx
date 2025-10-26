
import React, { useState, useEffect, useCallback } from 'react';
import { FileUpload } from './components/FileUpload';
import { IndexEditor } from './components/IndexEditor';
import { parseFile } from './services/fileParser';
import { generateIndex } from './services/geminiService';
import { IndexData, IndexEntry as IndexEntryType } from './types';
import { BookIcon, SparklesIcon, InfoIcon } from './components/Icons';

const sanitizeAndAddIds = (entries: any[]): IndexEntryType[] => {
  return entries.map(entry => ({
    id: crypto.randomUUID(),
    term: entry.term ?? 'Untitled Entry',
    locators: Array.isArray(entry.locators) ? entry.locators : [],
    significance: entry.significance ?? false,
    crossReferences: Array.isArray(entry.crossReferences) ? entry.crossReferences : [],
    subEntries: Array.isArray(entry.subEntries) ? sanitizeAndAddIds(entry.subEntries) : [],
  }));
};

function App() {
  const [file, setFile] = useState<File | null>(null);
  const [indexData, setIndexData] = useState<IndexData | null>(null);
  const [generationNotes, setGenerationNotes] = useState<string[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [loadingMessage, setLoadingMessage] = useState<string>('');
  const [error, setError] = useState<string | null>(null);

  const resetState = () => {
    setFile(null);
    setIndexData(null);
    setGenerationNotes([]);
    setError(null);
    setIsLoading(false);
  };

  const processFile = useCallback(async (uploadedFile: File) => {
    if (!uploadedFile) return;

    setIsLoading(true);
    setError(null);
    setIndexData(null);
    setGenerationNotes([]);

    try {
      setLoadingMessage('Parsing your document...');
      const documentChunks = await parseFile(uploadedFile);

      if (documentChunks.length === 0) {
        setError("Could not extract any text from the document.");
        setIsLoading(false);
        return;
      }
      
      setLoadingMessage('Generating index with Gemini AI...');
      const data = await generateIndex(documentChunks);
      
      if (data && data.index && Array.isArray(data.index)) {
        const sanitizedData: IndexData = {
          ...data,
          index: sanitizeAndAddIds(data.index)
        };
        setIndexData(sanitizedData);
        if (data.generationNotes && data.generationNotes.length > 0) {
          setGenerationNotes(data.generationNotes);
        }
      } else {
        throw new Error("The generated index data is not in the expected format.");
      }

    } catch (err) {
      if (err instanceof Error) {
        setError(err.message);
      } else {
        setError('An unknown error occurred during processing.');
      }
    } finally {
      setIsLoading(false);
      setLoadingMessage('');
    }
  }, []);

  useEffect(() => {
    if (file) {
      processFile(file);
    } else {
      resetState();
    }
  }, [file, processFile]);

  return (
    <div className="bg-slate-50 min-h-screen font-sans">
      <header className="bg-white border-b border-slate-200">
        <div className="container mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex items-center justify-between h-16">
            <div className="flex items-center gap-3">
                <BookIcon className="h-7 w-7 text-indigo-600"/>
                <h1 className="text-xl font-bold text-slate-800">AI Back-of-the-Book Indexer</h1>
            </div>
          </div>
        </div>
      </header>

      <main className="container mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-12">
        <div className="max-w-4xl mx-auto">
          {!indexData && !isLoading && (
            <div className="space-y-8">
              <div className="text-center">
                <h2 className="text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl">
                  Generate a Book Index in Seconds
                </h2>
                <p className="mt-4 text-lg text-slate-600">
                  Upload your document (PDF or EPUB) and let Gemini AI create a professional, hierarchical back-of-the-book index with page locators.
                </p>
              </div>

              <FileUpload file={file} setFile={setFile} />
            </div>
          )}

          {isLoading && (
            <div className="text-center bg-white p-8 rounded-lg shadow-md border border-slate-200">
                <SparklesIcon className="mx-auto h-12 w-12 text-indigo-500 animate-pulse" />
                <h3 className="mt-4 text-lg font-medium text-slate-800">{loadingMessage}</h3>
                <p className="mt-1 text-sm text-slate-500">Please be patient, this may take a minute or two...</p>
            </div>
          )}
          
          {error && (
            <div className="mt-6 bg-red-50 border border-red-200 text-red-800 p-4 rounded-lg">
              <p className="font-bold">Generation Failed</p>
              <p>{error}</p>
            </div>
          )}

          {indexData && !isLoading && (
            <div className="space-y-8">
              {generationNotes.length > 0 && (
                <div className="bg-blue-50 border border-blue-200 text-blue-800 p-4 rounded-lg">
                  <div className="flex">
                    <div className="flex-shrink-0">
                        <InfoIcon className="h-5 w-5 text-blue-400" />
                    </div>
                    <div className="ml-3">
                        <h3 className="text-sm font-medium">Generation Insights from the AI</h3>
                        <div className="mt-2 text-sm text-blue-700">
                            <ul className="list-disc space-y-1 pl-5">
                                {generationNotes.map((note, index) => (
                                    <li key={index}>{note}</li>
                                ))}
                            </ul>
                        </div>
                    </div>
                  </div>
                </div>
              )}
              <IndexEditor initialData={indexData} />
              <div className="text-center mt-8">
                <button
                    onClick={() => setFile(null)}
                    className="px-6 py-2 text-sm font-semibold text-indigo-600 bg-indigo-100 rounded-md hover:bg-indigo-200 focus:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-indigo-500 transition-colors"
                >
                    Start Over with a New Document
                </button>
              </div>
            </div>
          )}
        </div>
      </main>
    </div>
  );
}

export default App;
