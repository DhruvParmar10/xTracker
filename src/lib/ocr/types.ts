import type { CategoryOption, MemberOption } from "@/lib/items/queries";

export type OcrDocumentType =
  "driving_licence" | "passport" | "payment_card" | "generic";

export type OcrAlternateDate = {
  date: string;
  label: string;
};

export type OcrExtractedFields = {
  documentType: OcrDocumentType;
  title: string;
  categoryId: string | null;
  categoryHint: string | null;
  holderName: string | null;
  matchedMemberId: string | null;
  issueDate: string | null;
  expiryDate: string | null;
  idLast4: string | null;
  alternateExpiryDates: OcrAlternateDate[];
  rawText: string;
  confidence: number | null;
  warnings: string[];
};

export type OcrParseContext = {
  members: MemberOption[];
  categories: CategoryOption[];
  defaultOwnerMemberId: string;
  confidence?: number | null;
};

export type OcrParserDefinition = {
  type: OcrDocumentType;
  label: string;
  description: string;
  categoryHint: string | null;
  parse: (rawText: string, context: OcrParseContext) => OcrExtractedFields;
};
