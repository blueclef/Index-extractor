
import * as pdfjsLib from 'pdfjs-dist/build/pdf.mjs';
import JSZip from 'jszip';
import type { DocumentChunk } from '../types';

// Set up the PDF.js worker.
pdfjsLib.GlobalWorkerOptions.workerSrc = `https://unpkg.com/pdfjs-dist@4.4.168/build/pdf.worker.mjs`;

/**
 * Parses a PDF file and extracts its text content page by page.
 * @param file The PDF file to parse.
 * @returns A promise that resolves with an array of DocumentChunks.
 */
const parsePdf = async (file: File): Promise<DocumentChunk[]> => {
  const arrayBuffer = await file.arrayBuffer();
  const pdf = await pdfjsLib.getDocument(arrayBuffer).promise;
  const numPages = pdf.numPages;
  const chunks: DocumentChunk[] = [];

  for (let i = 1; i <= numPages; i++) {
    const page = await pdf.getPage(i);
    const textContent = await page.getTextContent();
    const pageText = textContent.items.map(item => 'str' in item ? item.str : '').join(' ');
    if (pageText.trim().length > 0) {
      chunks.push({
        location: `${i}`, // Use page number as location
        text: pageText,
      });
    }
  }

  return chunks;
};

/**
 * Parses an EPUB file and extracts its text content chapter by chapter.
 * @param file The EPUB file to parse.
 * @returns A promise that resolves with an array of DocumentChunks.
 */
const parseEpub = async (file: File): Promise<DocumentChunk[]> => {
    const zip = await JSZip.loadAsync(file);
    const parser = new DOMParser();
    const chunks: DocumentChunk[] = [];

    const containerFile = zip.file('META-INF/container.xml');
    if (!containerFile) throw new Error('Invalid EPUB: META-INF/container.xml not found.');
    
    const containerXmlText = await containerFile.async('string');
    const containerDoc = parser.parseFromString(containerXmlText, 'application/xml');
    const contentFilePath = containerDoc.getElementsByTagName('rootfile')[0]?.getAttribute('full-path');
    if (!contentFilePath) throw new Error('Invalid EPUB: Could not find content.opf path in container.xml.');

    const contentFile = zip.file(contentFilePath);
    if (!contentFile) throw new Error(`Invalid EPUB: ${contentFilePath} not found.`);

    const contentFileDir = contentFilePath.includes('/') ? contentFilePath.substring(0, contentFilePath.lastIndexOf('/')) : '';

    const contentXmlText = await contentFile.async('string');
    const contentDoc = parser.parseFromString(contentXmlText, 'application/xml');
    
    const manifestItems = new Map<string, string>();
    contentDoc.querySelectorAll('manifest item').forEach(item => {
        const id = item.getAttribute('id');
        const href = item.getAttribute('href');
        if (id && href) {
            const fullHref = contentFileDir ? `${contentFileDir}/${href}` : href;
            manifestItems.set(id, fullHref);
        }
    });

    const spineRefs = Array.from(contentDoc.querySelectorAll('spine itemref')).map(item => item.getAttribute('idref'));

    for (const idref of spineRefs) {
        if (!idref) continue;
        const filePath = manifestItems.get(idref);
        if (filePath) {
            const chapterFile = zip.file(filePath);
            if (chapterFile) {
                const chapterHtmlText = await chapterFile.async('string');
                const chapterDoc = parser.parseFromString(chapterHtmlText, 'application/xhtml+xml');
                const chapterText = chapterDoc.body.textContent?.trim();
                if (chapterText) {
                    // Use chapter file name as a rough locator for EPUBs
                    const location = filePath.split('/').pop()?.split('.')[0] ?? 'Chapter';
                    chunks.push({ location, text: chapterText });
                }
            }
        }
    }

    return chunks;
};


/**
 * Parses the content of a supported file (PDF or EPUB).
 * @param file The file to parse.
 * @returns A promise that resolves with the extracted text content as DocumentChunks.
 */
export const parseFile = async (file: File): Promise<DocumentChunk[]> => {
  if (file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf')) {
    return parsePdf(file);
  } else if (file.type === 'application/epub+zip' || file.name.toLowerCase().endsWith('.epub')) {
    return parseEpub(file);
  } else {
    throw new Error('Unsupported file type. Please upload a PDF or EPUB file.');
  }
};
