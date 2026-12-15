import { parseDrivingLicenceOcr } from "./driving-licence";
import { parseGenericDocumentOcr } from "./generic";
import { parsePassportOcr } from "./passport";
import { parsePaymentCardOcr } from "./payment-card";
import type {
  OcrDocumentType,
  OcrExtractedFields,
  OcrParseContext,
  OcrParserDefinition,
} from "./types";

export const OCR_PARSERS: Record<OcrDocumentType, OcrParserDefinition> = {
  driving_licence: {
    type: "driving_licence",
    label: "Driving licence",
    description:
      "Extracts issue date, NT/TR expiry date, holder name, and last 4 of DL number.",
    categoryHint: "Driving licence",
    parse: parseDrivingLicenceOcr,
  },
  passport: {
    type: "passport",
    label: "Passport",
    description:
      "Reads the passport bio page & MRZ for issue/expiry dates, holder name, and last 4 of passport number.",
    categoryHint: "Passport",
    parse: parsePassportOcr,
  },
  payment_card: {
    type: "payment_card",
    label: "Credit / Debit card",
    description:
      "Reads card expiry (MM/YY), holder name, and last 4 digits (front and/or back). Full card numbers are masked and never stored.",
    categoryHint: "Card",
    parse: parsePaymentCardOcr,
  },
  generic: {
    type: "generic",
    label: "Other document (generic)",
    description:
      "Detects dates and reference numbers from any general expiry document.",
    categoryHint: null,
    parse: parseGenericDocumentOcr,
  },
};

export const OCR_DOCUMENT_TYPE_OPTIONS: OcrParserDefinition[] = [
  OCR_PARSERS.driving_licence,
  OCR_PARSERS.passport,
  OCR_PARSERS.payment_card,
  OCR_PARSERS.generic,
];

/** Parse raw OCR text using the selected document type parser. */
export function parseOcrText(
  documentType: OcrDocumentType,
  rawText: string,
  context: OcrParseContext
): OcrExtractedFields {
  const parser = OCR_PARSERS[documentType] ?? OCR_PARSERS.generic;
  return parser.parse(rawText, context);
}

export type {
  OcrAlternateDate,
  OcrDocumentType,
  OcrExtractedFields,
  OcrParseContext,
  OcrParserDefinition,
} from "./types";
