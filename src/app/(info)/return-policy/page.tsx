import { PolicyPage, policyMetadata } from "@/components/policies/PolicyPage";

export const metadata = policyMetadata("return");

export default function Page() {
  return <PolicyPage policy="return" />;
}
