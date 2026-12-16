import type { Metadata } from "next";
import { FormResponseTable } from "@/components/admin/form-response-table";
import {
  getFormResponseManagement,
  hasValidFormResponseFilters,
  parseFormResponseFilters,
} from "@/modules/form-submissions/management";

export const metadata: Metadata = { title: "Respons Form" };

export default async function FormResponsesPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const query = await searchParams;
  const responses = await getFormResponseManagement(
    parseFormResponseFilters(query),
  );
  return (
    <FormResponseTable
      {...responses}
      filterError={!hasValidFormResponseFilters(query)}
    />
  );
}
