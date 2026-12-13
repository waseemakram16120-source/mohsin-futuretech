import { PolicyPage, policyMetadata } from "@/components/policies/PolicyPage";

export const metadata = policyMetadata("terms");

export default function Page() {
  return <PolicyPage policy="terms" />;
}
