import { readFile } from 'node:fs/promises';
import pdfParse from 'pdf-parse';
import type { RagPage } from '../types/rag.types';

interface PdfTextItem {
  str: string;
  transform: number[];
}

interface PdfTextContent {
  items: PdfTextItem[];
}

interface PdfPageData {
  pageNumber: number;
  getTextContent(options: {
    normalizeWhitespace: boolean;
    disableCombineTextItems: boolean;
  }): Promise<PdfTextContent>;
}

const HEADER_PATTERN = /^NEPAL DISASTER PREPAREDNESS & RESPONSE GUIDE$/i;
const PAGE_PATTERN = /^Page \d+$/i;

function cleanPageText(text: string): string {
  return text
    .split(/\r?\n/)
    .map((line) => line.replace(/\s+/g, ' ').trim())
    .filter(
      (line) =>
        line.length > 0 &&
        !HEADER_PATTERN.test(line) &&
        !PAGE_PATTERN.test(line),
    )
    .join('\n');
}

function renderPage(pageData: PdfPageData): Promise<string> {
  return pageData
    .getTextContent({
      normalizeWhitespace: false,
      disableCombineTextItems: false,
    })
    .then((textContent) => {
      let lastY: number | undefined;
      let text = '';

      for (const item of textContent.items) {
        if (typeof item.str !== 'string') {
          continue;
        }

        const y = Array.isArray(item.transform)
          ? Number(item.transform[5])
          : undefined;

        if (lastY !== undefined && y !== undefined && y !== lastY) {
          text += '\n';
        }

        text += item.str;
        lastY = y;
      }

      return text;
    });
}

export async function loadPdfPages(filePath: string): Promise<RagPage[]> {
  const buffer = await readFile(filePath);
  const pages = new Map<number, string>();

  await pdfParse(buffer, {
    pagerender: async (pageData: PdfPageData) => {
      const text = await renderPage(pageData);
      const pageNumber = Number(pageData.pageNumber);
      const resolvedPageNumber = Number.isFinite(pageNumber)
        ? pageNumber
        : pages.size + 1;

      pages.set(resolvedPageNumber, cleanPageText(text));

      return text;
    },
  });

  return [...pages.entries()]
    .sort(([left], [right]) => left - right)
    .map(([pageNumber, text]) => ({ pageNumber, text }));
}
