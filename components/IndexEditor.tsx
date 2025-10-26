import React, { useState } from 'react';
import * as docx from 'docx';
import jsPDF from 'jspdf';
import { IndexData, IndexEntry as IndexEntryType } from '../types';
import { IndexEntry } from './IndexEntry';
import { ClipboardIcon, ClipboardCheckIcon, DownloadIcon, WordIcon, PdfIcon } from './Icons';

interface IndexEditorProps {
  initialData: IndexData;
}

// Helper function to recursively find and update an entry
const findAndUpdateEntry = (entries: IndexEntryType[], updatedEntry: IndexEntryType): IndexEntryType[] => {
  return entries.map(entry => {
    if (entry.id === updatedEntry.id) {
      return updatedEntry;
    }
    if (entry.subEntries && entry.subEntries.length > 0) {
      return {
        ...entry,
        subEntries: findAndUpdateEntry(entry.subEntries, updatedEntry)
      };
    }
    return entry;
  });
};

// Helper function to recursively find and delete an entry
const findAndDeleteEntry = (entries: IndexEntryType[], entryIdToDelete: string): IndexEntryType[] => {
    return entries.filter(entry => entry.id !== entryIdToDelete).map(entry => {
        if (entry.subEntries && entry.subEntries.length > 0) {
            return {
                ...entry,
                subEntries: findAndDeleteEntry(entry.subEntries, entryIdToDelete)
            };
        }
        return entry;
    });
};

// Custom component to work around potential CDN export issues with docx.FieldChar
class CustomFieldChar extends docx.XmlComponent {
    constructor(type: 'begin' | 'end' | 'separate') {
        super("w:fldChar");
        // FIX: The 'root' property is protected on the base XmlComponent and may not be correctly
        // inferred by the type checker in all environments. Using 'as any' bypasses this issue.
        // Additionally, FieldCharAttributes is an internal class; the public API uses 'Attributes'.
        (this as any).root.push(new docx.Attributes({
            "w:fldCharType": type,
        }));
    }
}

export const IndexEditor: React.FC<IndexEditorProps> = ({ initialData }) => {
  const [indexData, setIndexData] = useState<IndexData>(initialData);
  const [copyStatus, setCopyStatus] = useState<'idle' | 'copied'>('idle');

  const handleUpdateEntry = (updatedEntry: IndexEntryType) => {
    setIndexData(prevData => ({
      ...prevData,
      index: findAndUpdateEntry(prevData.index, updatedEntry)
    }));
  };
  
  const handleDeleteEntry = (entryId: string) => {
    setIndexData(prevData => ({
      ...prevData,
      index: findAndDeleteEntry(prevData.index, entryId)
    }));
  };

  const formatIndexAsText = (entries: IndexEntryType[], level = 0): string => {
    let text = '';
    entries.forEach(entry => {
        text += '  '.repeat(level);
        text += entry.term;
        if (entry.locators.length > 0) {
            text += `, ${entry.locators.join(', ')}`;
        }
        if (entry.crossReferences.length > 0) {
            entry.crossReferences.forEach(cr => {
                text += `; ${cr.type} ${cr.target}`;
            });
        }
        text += '\n';
        if (entry.subEntries.length > 0) {
            text += formatIndexAsText(entry.subEntries, level + 1);
        }
    });
    return text;
  };

  const handleCopyToClipboard = () => {
    const textToCopy = formatIndexAsText(indexData.index);
    navigator.clipboard.writeText(textToCopy).then(() => {
        setCopyStatus('copied');
        setTimeout(() => setCopyStatus('idle'), 2000);
    });
  };

  const handleDownload = (format: 'json' | 'txt') => {
    const data = format === 'json' ? JSON.stringify(indexData, null, 2) : formatIndexAsText(indexData.index);
    const blob = new Blob([data], { type: format === 'json' ? 'application/json' : 'text/plain' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `index.${format}`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const handleDownloadPdf = () => {
    const doc = new jsPDF();
    let y = 15;
    const pageHeight = doc.internal.pageSize.height;
    const margin = 15;
    const lineHeight = 7;
    const indentSize = 8;

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(12);
    doc.text('Generated Index', margin, y);
    y += lineHeight * 2;
    doc.setFontSize(10);

    const renderEntries = (entries: IndexEntryType[], level: number) => {
      entries.forEach(entry => {
        if (y > pageHeight - margin) {
          doc.addPage();
          y = margin;
        }

        const x = margin + (level * indentSize);
        let currentX = x;

        // Render term
        doc.setFont('helvetica', 'normal');
        doc.text(entry.term, currentX, y);
        currentX += doc.getStringUnitWidth(entry.term) * doc.getFontSize() / doc.internal.scaleFactor;
        
        // Render locators
        if (entry.locators.length > 0) {
            doc.text(', ', currentX, y);
            currentX += doc.getStringUnitWidth(', ') * doc.getFontSize() / doc.internal.scaleFactor;
            
            entry.locators.forEach((loc, index) => {
                doc.setFont('helvetica', entry.significance ? 'bold' : 'normal');
                const locText = loc + (index < entry.locators.length - 1 ? ', ' : '');
                doc.text(locText, currentX, y);
                currentX += doc.getStringUnitWidth(locText) * doc.getFontSize() / doc.internal.scaleFactor;
            });
        }
        
        // Render cross-references
        doc.setFont('helvetica', 'italic');
        entry.crossReferences.forEach(cr => {
            const crText = `; ${cr.type} ${cr.target}`;
            doc.text(crText, currentX, y);
            currentX += doc.getStringUnitWidth(crText) * doc.getFontSize() / doc.internal.scaleFactor;
        });

        y += lineHeight;

        if (entry.subEntries.length > 0) {
            renderEntries(entry.subEntries, level + 1);
        }
      });
    };

    renderEntries(indexData.index, 0);
    doc.save('index.pdf');
  };

  const handleDownloadDocx = () => {
    const paragraphs: docx.Paragraph[] = [];

    const generateXeFields = (entries: IndexEntryType[], parentTerm: string | null = null) => {
      entries.forEach(entry => {
        const currentTerm = parentTerm ? `${parentTerm}:${entry.term}` : entry.term;
        
        let instruction = `XE "${currentTerm}"`;
        if (entry.significance) {
            instruction += " \\b";
        }
        if (entry.crossReferences.length > 0) {
            // Word's XE field typically handles one cross-reference.
            const cr = entry.crossReferences[0];
            instruction += ` \\t "${cr.type} ${cr.target}"`;
        }

        paragraphs.push(new docx.Paragraph({
            children: [
                new docx.Run({ children: [new CustomFieldChar('begin')] }),
                new docx.Run({ children: [new docx.InstructionText(instruction)] }),
                new docx.Run({ children: [new CustomFieldChar('separate')] }),
                new docx.Run({ children: [new CustomFieldChar('end')] }),
            ],
        }));

        if (entry.subEntries.length > 0) {
            generateXeFields(entry.subEntries, currentTerm);
        }
      });
    };

    generateXeFields(indexData.index);

    const doc = new docx.Document({
        sections: [{
            properties: {},
            children: paragraphs,
        }],
    });

    docx.Packer.toBlob(doc).then(blob => {
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = 'index.docx';
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        URL.revokeObjectURL(url);
    });
  };

  return (
    <div className="bg-white p-6 sm:p-8 rounded-lg shadow-md border border-slate-200">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between mb-6 pb-4 border-b border-slate-200">
        <h2 className="text-2xl font-bold text-slate-800 mb-3 sm:mb-0">Generated Index</h2>
        <div className="flex items-center gap-2 flex-wrap">
            <button
                onClick={handleCopyToClipboard}
                className="flex items-center gap-2 px-3 py-1.5 text-sm font-semibold text-slate-700 bg-slate-100 rounded-md hover:bg-slate-200 focus:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-indigo-500 transition-colors"
            >
                {copyStatus === 'copied' ? <ClipboardCheckIcon className="w-4 h-4 text-green-600"/> : <ClipboardIcon className="w-4 h-4"/>}
                {copyStatus === 'copied' ? 'Copied!' : 'Copy Text'}
            </button>
            <button
                onClick={() => handleDownload('txt')}
                className="flex items-center gap-2 px-3 py-1.5 text-sm font-semibold text-slate-700 bg-slate-100 rounded-md hover:bg-slate-200 focus:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-indigo-500 transition-colors"
            >
                <DownloadIcon className="w-4 h-4"/>
                TXT
            </button>
            <button
                onClick={() => handleDownloadDocx()}
                className="flex items-center gap-2 px-3 py-1.5 text-sm font-semibold text-slate-700 bg-slate-100 rounded-md hover:bg-slate-200 focus:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-indigo-500 transition-colors"
            >
                <WordIcon className="w-4 h-4"/>
                Word
            </button>
            <button
                onClick={() => handleDownloadPdf()}
                className="flex items-center gap-2 px-3 py-1.5 text-sm font-semibold text-slate-700 bg-slate-100 rounded-md hover:bg-slate-200 focus:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-indigo-500 transition-colors"
            >
                <PdfIcon className="w-4 h-4"/>
                PDF
            </button>
        </div>
      </div>
      
      <div className="text-sm text-slate-800 space-y-1 font-mono">
        {indexData.index.map((entry) => (
          <IndexEntry 
            key={entry.id} 
            entry={entry} 
            level={0} 
            onUpdate={handleUpdateEntry}
            onDelete={handleDeleteEntry}
          />
        ))}
      </div>
    </div>
  );
};