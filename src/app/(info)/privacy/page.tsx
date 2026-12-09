import { PolicyPage, policyMetadata } from "@/components/policies/PolicyPage";

export const metadata = policyMetadata("privacy");

export default function Page() {
  return <PolicyPage policy="privacy" />;
}
