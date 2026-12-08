import { PolicyPage, policyMetadata } from "@/components/policies/PolicyPage";

export const metadata = policyMetadata("refund");

export default function Page() {
  return <PolicyPage policy="refund" />;
}
