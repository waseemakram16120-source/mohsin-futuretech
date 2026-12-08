import type { Metadata } from "next";
import { InfoPage } from "@/components/layout/InfoPage";
import { policyPage, type PolicyKey } from "@/config/policies";
import { getStoreSettings } from "@/lib/catalog/queries";
import { policyText } from "@/lib/policies";
import { OtherPolicies, PolicyContent } from "./PolicyContent";

export function policyMetadata(key: PolicyKey): Metadata {
  const meta = policyPage(key);
  return { title: meta.title, description: meta.description, alternates: { canonical: meta.path } };
}

/** One policy page: admin text from Settings, else the default wording. */
export async function PolicyPage({ policy }: { policy: PolicyKey }) {
  const meta = policyPage(policy);
  const settings = await getStoreSettings();
  return (
    <InfoPage title={meta.title} intro={meta.description}>
      <PolicyContent text={policyText(policy, settings)} />
      <OtherPolicies current={policy} />
    </InfoPage>
  );
}
