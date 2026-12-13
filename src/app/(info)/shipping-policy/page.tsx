import { PolicyPage, policyMetadata } from "@/components/policies/PolicyPage";

export const metadata = policyMetadata("shipping");

export default function Page() {
  return <PolicyPage policy="shipping" />;
}
